import { isPromoOriginalesActive, PROMO_ORIGINALES, PROMOS } from '../data/promos'

// Estado de la Promo Navideña: cuántas botellas originales hay y si ya aplica
export function originalPromoStatus(cart) {
  const active = isPromoOriginalesActive()
  const items = cart.filter((i) => i.variant === PROMO_ORIGINALES.size)
  const units = items.reduce((s, i) => s + i.quantity, 0)
  const pricedTotal = items.reduce((s, i) => s + (isQuote(i.price) ? 0 : i.price * i.quantity), 0)
  const hasQuoted = items.some((i) => isQuote(i.price))
  const qualifies = active && units >= PROMO_ORIGINALES.minQty
  const saving = qualifies ? Math.round(pricedTotal * PROMO_ORIGINALES.percent / 100) : 0
  return { active, units, missing: Math.max(0, PROMO_ORIGINALES.minQty - units), qualifies, saving, hasQuoted }
}

export const isQuote = (price) => typeof price !== 'number'
export const formatQ = (n) => `Q${n.toLocaleString('es-GT')}`
export const priceLabel = (price) => (isQuote(price) ? 'Cotizar' : formatQ(price))

export const genderLabel = (p) => p.subcategory || 'Unisex'
export const brandLabel = (p) => p.brand || p.category

// Calcula subtotal, descuentos por combos de PROMOS y total
export function computeTotals(cart) {
  let subtotal = 0
  let hasQuote = false
  const unitsBySize = {}
  const unitPriceBySize = {}
  for (const item of cart) {
    if (isQuote(item.price)) { hasQuote = true; continue }
    subtotal += item.price * item.quantity
    unitsBySize[item.variant] = (unitsBySize[item.variant] || 0) + item.quantity
    unitPriceBySize[item.variant] = item.price
  }
  const applied = []
  for (const promo of PROMOS) {
    const { size, qty } = promo.bundle
    const units = unitsBySize[size] || 0
    const times = Math.floor(units / qty)
    if (times > 0) {
      const saving = (unitPriceBySize[size] * qty - promo.price) * times
      if (saving > 0) {
        applied.push({ id: promo.id, title: promo.title, times, saving })
        unitsBySize[size] -= times * qty
      }
    }
  }
  const original = originalPromoStatus(cart)
  if (original.qualifies && original.saving > 0) {
    applied.push({ id: PROMO_ORIGINALES.id, title: `${PROMO_ORIGINALES.title} · ${PROMO_ORIGINALES.percent}% en originales`, times: 1, saving: original.saving })
  }
  const discount = applied.reduce((s, a) => s + a.saving, 0)
  const count = cart.reduce((s, i) => s + i.quantity, 0)
  return { subtotal, discount, total: subtotal - discount, applied, hasQuote, count, original }
}

// Sugerencia de cuántos faltan para completar el siguiente combo
export function nextPromoHint(cart) {
  const original = originalPromoStatus(cart)
  if (original.active && original.units > 0 && original.missing > 0) {
    return `Agrega ${original.missing} botella${original.missing > 1 ? 's' : ''} original${original.missing > 1 ? 'es' : ''} más y activa la ${PROMO_ORIGINALES.title}: ${PROMO_ORIGINALES.percent}% de descuento en tus originales`
  }
  const units = {}
  for (const i of cart) units[i.variant] = (units[i.variant] || 0) + i.quantity
  for (const promo of PROMOS) {
    const have = units[promo.bundle.size] || 0
    const missing = promo.bundle.qty - (have % promo.bundle.qty)
    if (have > 0 && missing > 0 && missing < promo.bundle.qty) {
      return `Agrega ${missing} más de ${promo.bundle.size} y activa “${promo.title} por ${formatQ(promo.price)}”`
    }
  }
  return null
}
