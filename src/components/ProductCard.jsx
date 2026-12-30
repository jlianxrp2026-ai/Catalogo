import { useState } from 'react'
import BottleArt from './BottleArt'
import { useExistencias } from '../lib/existencias'
import { useTilt } from '../lib/motion'
import { perfumePath } from '../lib/links'
import { brandLabel, genderLabel, priceLabel } from '../lib/catalog'

// Nombre corto de la presentación, solo para mostrar: en el celular la tarjeta es angosta
const CORTOS = { 'DECANTS 10ML': 'Decant 10 ML', '60 ML (Genérico)': '60 ML genérico', '100 ML (Genérico)': '100 ML genérico', 'Botella Completa (Original)': 'Botella original', 'Relleno (Genérico)': 'Relleno genérico' }

export function ProductMedia({ product, className = '' }) {
  return product.image ? (
    <img src={product.image} alt={product.name} className={`product-image ${className}`} loading="lazy" decoding="async" />
  ) : (
    <BottleArt name={product.name} brand={product.brand} className={className} />
  )
}

export default function ProductCard({ product, onAdd, onOpen, style, defaultSize, rank }) {
  const [optIdx, setOptIdx] = useState(() => Math.max(0, product.options.findIndex((o) => o.size === defaultSize)))
  const [added, setAdded] = useState(false)
  const tiltRef = useTilt(8)
  const stock = useExistencias().get(product.name)
  const few = stock && [...stock.values()].every((v) => v === 'pocas')
  const option = product.options[optIdx]

  const handleAdd = (e) => {
    e.stopPropagation()
    onAdd(product, option)
    setAdded(true)
    setTimeout(() => setAdded(false), 1200)
  }

  // Link de verdad (para Google y para abrir en otra pestaña); el clic normal abre la ficha aquí mismo
  const link = {
    href: perfumePath(product),
    draggable: false,
    onClick: (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return
      e.preventDefault()
      onOpen(product)
    },
  }

  return (
    <article className="pcard" data-reveal style={style}>
      <div className="pcard-tilt" ref={tiltRef}>
        <a className="pcard-media" {...link} aria-label={`Ver notas de ${product.name}`}>
          <span className="pcard-glare" aria-hidden="true" />
          <span className="pcard-badge">{product.category}</span>
          {rank && <span className="pcard-rank" aria-label={`Puesto ${rank}`}>#{rank}</span>}
          {stock && <span className={`pcard-stock ${few ? 'is-few' : ''}`}>{few ? 'Últimas unidades' : 'En existencia'}</span>}
          {!product.image && <span className="pcard-ref">Imagen referencial</span>}
          <ProductMedia product={product} />
          <span className="pcard-hint">Ver notas</span>
        </a>
        <div className="pcard-body">
          <span className="pcard-brand">{brandLabel(product)} · {genderLabel(product)}</span>
          <h3 className="pcard-name"><a {...link} tabIndex={-1}>{product.name}</a></h3>
          {product.accords?.length > 0 && (
            <div className="pcard-accords">
              {product.accords.slice(0, 3).map((a) => <span key={a}>{a}</span>)}
            </div>
          )}
          <div className="pcard-buy">
            <select className="pcard-select" value={optIdx} onChange={(e) => setOptIdx(Number(e.target.value))} aria-label="Presentación">
              {product.options.map((o, i) => (
                <option key={o.size} value={i}>{priceLabel(o.price)} · {CORTOS[o.size] || o.size}{stock?.has(o.size) ? stock.get(o.size) === 'pocas' ? ' · Últimas unidades' : ' · En existencia' : ''}</option>
              ))}
            </select>
            <button className={`btn btn-solid pcard-add ${added ? 'is-added' : ''}`} onClick={handleAdd}>
              {added ? '✓ Agregado' : '+ Agregar'}
            </button>
          </div>
        </div>
      </div>
    </article>
  )
}
