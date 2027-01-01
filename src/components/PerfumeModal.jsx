import { useState } from 'react'
import Compartir from './Compartir'
import { ProductMedia } from './ProductCard'
import { ResenasPerfume } from './Resenas'
import { brandLabel, genderLabel, priceLabel } from '../lib/catalog'
import { ENTREGA, usePresentacion } from '../lib/existencias'
import { useTilt } from '../lib/motion'
import { fraseRef, leerRef } from '../lib/referido'

const PHONE = '50231158711'
const SEASONS = ['Primavera', 'Verano', 'Otoño', 'Invierno']
const SEASON_ICON = { Primavera: '🌸', Verano: '☀️', Otoño: '🍂', Invierno: '❄️' }

// Ficha detallada estilo Fragrantica: acordes, pirámide olfativa y clima ideal
export default function PerfumeModal({ product, onClose, onAdd, defaultSize }) {
  const { stock, optIdx, setOptIdx, option } = usePresentacion(product, defaultSize)
  const [added, setAdded] = useState(false)
  const tiltRef = useTilt(14)
  const seasons = product.climate?.seasons || []
  const isRec = (s) => seasons.includes(s) || seasons.includes('Todas las estaciones')

  const add = () => {
    onAdd(product, option)
    setAdded(true)
    setTimeout(() => setAdded(false), 1400)
  }

  const [sharing, setSharing] = useState(false)

  const waText = encodeURIComponent(
    `${leerRef() ? `¡Hola! ${fraseRef(leerRef())}. ` : '¡Hola! '}Me interesa este perfume del catálogo:\n\n*${product.name}*${product.brand ? ` (${product.brand})` : ''}\n- Presentación: ${option.size} (${priceLabel(option.price)})\n\n¿Tienen disponibilidad?`,
  )

  const tiers = [
    ['Notas de salida', 'Primeros 15-30 min', product.notes?.top],
    ['Notas de corazón', 'El alma de la fragancia', product.notes?.heart],
    ['Notas de fondo', 'Fijación 8h+', product.notes?.base],
  ].filter(([, , n]) => n?.length)

  return (
    <div className="perfume-modal-overlay open" onClick={onClose}>
      <div className="perfume-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={product.name}>
        <div className="modal-header-bar">
          <div>
            <span className="modal-header-category">{brandLabel(product)} • {product.category} • {genderLabel(product)}</span>
            <h2 className="modal-header-nombre">{product.name}</h2>
          </div>
          <button className="modal-close-btn" onClick={onClose} aria-label="Cerrar">✕</button>
        </div>

        <div className="modal-content-scroll">
          <div className="modal-left-column">
            <div className="modal-image-box modal-3d" ref={tiltRef}>
              <ProductMedia product={product} className="modal-perfume-img" />
              {!product.image && <span className="pcard-ref">Imagen referencial</span>}
            </div>

            <div className="modal-specs-grid">
              <div className="spec-card"><span className="spec-label">Duración</span><span className="spec-value">{(product.longevity || '8 - 12+ Horas').split('(')[0]}</span></div>
              <div className="spec-card"><span className="spec-label">Estela</span><span className="spec-value">{(product.sillage || 'Moderada').split('(')[0]}</span></div>
              <div className="spec-card"><span className="spec-label">Género</span><span className="spec-value">{genderLabel(product)}</span></div>
              <div className="spec-card"><span className="spec-label">Marca</span><span className="spec-value">{brandLabel(product)}</span></div>
            </div>

            <div className="modal-purchase-box">
              <span className="purchase-box-title">Seleccionar presentación</span>
              <div className="size-pills">
                {product.options.map((o, i) => (
                  <button key={o.size} className={`size-pill ${i === optIdx ? 'on' : ''}`} onClick={() => setOptIdx(i)}>
                    <span>{o.size}</span><strong>{priceLabel(o.price)}</strong>
                  </button>
                ))}
              </div>
              {stock && (stock.has(option.size)
                ? <p className="modal-stock">{stock.get(option.size) === 'pocas' ? 'Últimas unidades' : 'En existencia'} · entrega en {ENTREGA}</p>
                : <p className="modal-stock is-order">Esta presentación es por pedido; te decimos el tiempo por WhatsApp.</p>)}
              <button className={`btn btn-solid ${added ? 'is-added' : ''}`} onClick={add}>
                {added ? '✓ Agregado a tu pedido' : 'Agregar al pedido'}
              </button>
              <a className="btn btn-ghost" href={`https://wa.me/${PHONE}?text=${waText}`} target="_blank" rel="noopener noreferrer">
                Preguntar por WhatsApp
              </a>
              <button className="btn btn-ghost" onClick={() => setSharing(true)}>Compartir en estados</button>
            </div>
          </div>

          <div className="modal-right-column">
            <div className="detail-title-section">
              <h2 className="detail-perfume-title">{product.name}</h2>
              {product.aromaFamilies?.length > 0 && (
                <div className="family-tags">{product.aromaFamilies.map((f) => <span key={f}>{f}</span>)}</div>
              )}
              <p className="detail-perfume-desc">{product.description}</p>
            </div>

            {product.accords?.length > 0 && (
              <section>
                <h4 className="fragrantica-section-title"><span>✦</span> Acordes principales</h4>
                <div className="accord-bars">
                  {product.accords.map((a, i) => (
                    <div key={a} className="accord-bar" style={{ '--w': `${100 - i * (60 / product.accords.length)}%`, '--i': i }}>
                      <span>{a}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {tiers.length > 0 && (
              <section>
                <h4 className="fragrantica-section-title"><span>▲</span> Pirámide olfativa</h4>
                <div className="pyramid-box">
                  {tiers.map(([title, timing, notes]) => (
                    <div key={title} className="pyramid-tier">
                      <div className="pyramid-tier-header"><span>{title}</span><span className="tier-timing">({timing})</span></div>
                      <div className="notes-chips-list">{notes.map((n) => <span key={n} className="note-chip">{n}</span>)}</div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {product.climate && (
              <section>
                <h4 className="fragrantica-section-title"><span>◐</span> Clima y ocasión ideal</h4>
                <div className="climate-box">
                  <div className="climate-groups">
                    <div className="climate-subgroup">
                      <span className="climate-subgroup-title">Estaciones</span>
                      <div className="season-badges-list">
                        {SEASONS.map((s) => <span key={s} className={`season-badge ${isRec(s) ? 'recommended' : ''}`}>{SEASON_ICON[s]} {s}</span>)}
                      </div>
                    </div>
                    <div className="climate-subgroup">
                      <span className="climate-subgroup-title">Momento del día</span>
                      <div className="season-badges-list">
                        {(product.climate.time || []).map((t) => <span key={t} className="season-badge recommended">{t === 'Día' ? '☀️ Día' : t === 'Noche' ? '🌙 Noche' : `✨ ${t}`}</span>)}
                      </div>
                    </div>
                  </div>
                  {product.climate.occasion && <div className="occasion-text-box"><strong>Recomendación:</strong> {product.climate.occasion}</div>}
                </div>
              </section>
            )}
            <ResenasPerfume product={product} />
          </div>
        </div>
        {/* En el celular, precio y compra siempre a la vista: muchas clientas llegan directo a esta ficha por un link */}
        <div className="modal-comprar">
          <p><strong>{priceLabel(option.price)}</strong><span>{option.size}</span></p>
          <button className={`btn btn-solid ${added ? 'is-added' : ''}`} onClick={add}>{added ? '✓ Agregado' : 'Agregar al pedido'}</button>
        </div>
        {sharing && <Compartir product={product} defaultSize={option.size} onClose={() => setSharing(false)} />}
      </div>
    </div>
  )
}
