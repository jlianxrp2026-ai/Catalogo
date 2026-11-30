import { PROMOS } from '../data/promos'
import { formatQ } from '../lib/catalog'

// Pantalla de entrada con las ofertas vigentes
export default function PromoIntro({ open, onClose, onShopPromo }) {
  if (!open) return null
  return (
    <div className="promo-intro" role="dialog" aria-modal="true" aria-label="Promociones" onClick={onClose}>
      <div className="promo-intro-panel" onClick={(e) => e.stopPropagation()}>
        <button className="promo-intro-close" onClick={onClose} aria-label="Cerrar promociones">✕</button>
        <span className="eyebrow">Ofertas de la semana</span>
        <h2 className="promo-intro-title">Lujo que se lleva en la piel,<br /><em>a mejor precio</em></h2>
        <div className="promo-intro-grid">
          {PROMOS.map((p, i) => (
            <button key={p.id} className="promo-ticket" style={{ '--i': i }} onClick={() => onShopPromo(p)}>
              <span className="promo-ticket-tag">{p.tag}</span>
              <span className="promo-ticket-title">{p.title}</span>
              <span className="promo-ticket-price">
                {formatQ(p.price)}
                {p.regular > p.price && <s>{formatQ(p.regular)}</s>}
              </span>
              <span className="promo-ticket-detail">{p.detail}</span>
              <span className="promo-ticket-cta">Armar mi combo →</span>
            </button>
          ))}
        </div>
        <button className="btn btn-ghost promo-intro-skip" onClick={onClose}>Ver el catálogo completo</button>
      </div>
    </div>
  )
}
