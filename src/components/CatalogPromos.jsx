import { isPromoOriginalesActive, PROMO_ORIGINALES, PROMOS } from '../data/promos'
import { formatQ, originalPromoStatus } from '../lib/catalog'

// Pips llenos y texto de avance de una promo
const progress = (units, qty, doneText) => {
  if (doneText) return { filled: qty, done: true, label: doneText }
  if (units === 0) return { filled: 0, done: false, label: 'Toca para elegir' }
  const missing = qty - units
  return { filled: units, done: false, label: `Llevas ${units}, te falta${missing > 1 ? 'n' : ''} ${missing}` }
}

// Todas las promociones vigentes en una sola lista, con el progreso de cada una según el carrito
function catalogPromoList(cart) {
  const units = {}
  for (const i of cart) units[i.variant] = (units[i.variant] || 0) + i.quantity
  const list = []
  if (isPromoOriginalesActive()) {
    const st = originalPromoStatus(cart)
    list.push({
      id: PROMO_ORIGINALES.id,
      tag: '🎄 Navidad',
      title: `${PROMO_ORIGINALES.minQty} Perfumes originales`,
      price: `-${PROMO_ORIGINALES.percent}%`,
      detail: `${PROMO_ORIGINALES.percent}% de descuento en botellas originales al llevar ${PROMO_ORIGINALES.minQty} o más.`,
      size: PROMO_ORIGINALES.size,
      qty: PROMO_ORIGINALES.minQty,
      ...progress(st.units, PROMO_ORIGINALES.minQty, st.qualifies ? `¡Activada! Ahorras ${formatQ(st.saving)}` : null),
      featured: true,
    })
  }
  for (const p of PROMOS) {
    const total = units[p.bundle.size] || 0
    const times = Math.floor(total / p.bundle.qty)
    const extra = total % p.bundle.qty
    list.push({
      id: p.id,
      tag: p.tag,
      title: p.title,
      price: formatQ(p.price),
      regular: p.regular > p.price ? formatQ(p.regular) : null,
      detail: p.detail,
      size: p.bundle.size,
      qty: p.bundle.qty,
      ...(times > 0 && extra > 0
        ? { filled: extra, done: true, label: `¡Activada${times > 1 ? ` ×${times}` : ''}! Llevas ${extra} para otro combo` }
        : progress(total, p.bundle.qty, times > 0 ? `¡Activada${times > 1 ? ` ×${times}` : ''}!` : null)),
    })
  }
  return list
}

export default function CatalogPromos({ cart, activeId, onSelect, onOpenCart }) {
  const promos = catalogPromoList(cart)
  const active = promos.find((p) => p.id === activeId)
  return (
    <section className="cat-promos" aria-label="Promociones vigentes">
      <div className="cat-promos-head">
        <span className="eyebrow">Promociones vigentes</span>
        <span className="cat-promos-tip">Toca una para ver todo el catálogo en esa presentación</span>
      </div>
      <div className="cat-promos-row">
        {promos.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={p.id === activeId}
              className={`cat-promo ${p.id === activeId ? 'on' : ''} ${p.done ? 'is-done' : ''} ${p.featured ? 'is-featured' : ''}`}
              onClick={() => onSelect(p.id === activeId ? null : p.id)}
            >
              <span className="cat-promo-top">
                <span className="cat-promo-tag">{p.tag}</span>
                <span className="cat-promo-price">{p.price}{p.regular && <s>{p.regular}</s>}</span>
              </span>
              <strong className="cat-promo-title">{p.title}</strong>
              <span className="cat-promo-meter" aria-hidden="true">
                {Array.from({ length: p.qty }, (_, i) => <i key={i} className={i < p.filled ? 'on' : ''} />)}
              </span>
              <span className="cat-promo-state">{p.label}</span>
            </button>
        ))}
      </div>
      {active && (
        <div className={`cat-promo-detail ${active.done ? 'is-done' : ''}`} role="status">
          <p><strong>{active.title}:</strong> {active.detail} Las tarjetas ya muestran la presentación <em>{active.size}</em>.</p>
          <div className="cat-promo-detail-actions">
            {active.done && <button className="btn btn-solid" onClick={onOpenCart}>Ver carrito</button>}
            <button className="link-btn" onClick={() => onSelect(null)}>Quitar promo</button>
          </div>
        </div>
      )}
    </section>
  )
}
