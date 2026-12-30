import { catalogPromos } from '../lib/catalog'

export default function CatalogPromos({ cart, activeId, onSelect, onOpenCart }) {
  const promos = catalogPromos(cart)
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
