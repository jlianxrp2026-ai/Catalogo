import { promoCards } from '../lib/catalog'

// Pantalla de entrada con las ofertas vigentes
export default function PromoIntro({ open, onClose, onShopPromo }) {
  if (!open) return null
  // Si hay promos de temporada, la entrada muestra solo esas (las demás siguen en "Ofertas")
  const cards = promoCards()
  const temporada = cards.filter((p) => p.temporada)
  return (
    <div className="promo-intro" role="dialog" aria-modal="true" aria-label="Promociones" onClick={onClose}>
      <div className="promo-intro-panel" onClick={(e) => e.stopPropagation()}>
        <button className="promo-intro-close" onClick={onClose} aria-label="Cerrar promociones">✕</button>
        <span className="eyebrow">{temporada.length ? 'Promos de enero' : 'Ofertas de la semana'}</span>
        <h2 className="promo-intro-title">Lujo que se lleva en la piel,<br /><em>a mejor precio</em></h2>
        <div className="promo-intro-grid">
          {(temporada.length ? temporada : cards).map((p, i) => (
            <button key={p.id} className="promo-ticket" style={{ '--i': i }} onClick={() => onShopPromo(p)}>
              <span className="promo-ticket-tag">{p.tag}</span>
              <span className="promo-ticket-title">{p.title}</span>
              <span className="promo-ticket-price">
                {p.priceText}
                {p.regularText && <s>{p.regularText}</s>}
              </span>
              <span className="promo-ticket-detail">{p.detail}</span>
              <span className="promo-ticket-cta">{p.cta} →</span>
            </button>
          ))}
        </div>
        <button className="btn btn-ghost promo-intro-skip" onClick={onClose}>Ver el catálogo completo</button>
      </div>
    </div>
  )
}
