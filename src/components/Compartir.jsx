import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import BottleArt from './BottleArt'
import { CORTOS, isQuote, priceLabel } from '../lib/catalog'
import { crearHistoria } from '../lib/historia'
import { perfumePath } from '../lib/links'
import { conRef, leerRef } from '../lib/referido'
import './compartir.css'

const esCelular = () => window.matchMedia('(pointer: coarse)').matches

// Compartir un perfume: imagen para estados e historias (con el link y un código QR) o solo el link
export default function Compartir({ product, defaultSize, onClose }) {
  const conPrecio = product.options.filter((o) => !isQuote(o.price))
  const [size, setSize] = useState(conPrecio.some((o) => o.size === defaultSize) ? defaultSize : '')
  const [imagen, setImagen] = useState(null) // { file, src, size }
  const [msg, setMsg] = useState('')
  const dibujo = useRef(null)
  // Si entró con el link de una revendedora, lo que comparta lleva el mismo código
  const url = conRef(window.location.origin + perfumePath(product), leerRef())
  const price = conPrecio.find((o) => o.size === size)?.price
  const texto = `${product.name}${product.brand ? ` de ${product.brand}` : ''}${price ? ` · ${priceLabel(price)}` : ''}\nMíralo y pídelo aquí: ${url}`

  // La imagen se prepara al abrir: el menú de compartir del teléfono solo se abre justo al tocar el botón
  useEffect(() => {
    let vigente = true
    let src
    crearHistoria({ product, dibujo: dibujo.current?.querySelector('svg'), precio: price ? { size: CORTOS[size] || size, texto: priceLabel(price) } : null, url })
      .then((file) => {
        if (!vigente) return
        src = URL.createObjectURL(file)
        setImagen({ file, src, size })
      })
      .catch(() => { if (vigente) setMsg('No se pudo crear la imagen. Puedes compartir el link.') })
    return () => { vigente = false; if (src) URL.revokeObjectURL(src) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.id, product.image, size, price])

  useEffect(() => {
    const cerrar = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    window.addEventListener('keydown', cerrar, true)
    return () => window.removeEventListener('keydown', cerrar, true)
  }, [onClose])

  const lista = imagen?.size === size
  const puede = lista && esCelular() && navigator.canShare?.({ files: [imagen.file] })

  // Instagram, Facebook y TikTok reciben solo la imagen: con texto, en algunos teléfonos no salen en el menú
  const compartir = async (conTexto) => {
    // El link también queda copiado, para el sticker "Enlace" de las historias
    navigator.clipboard?.writeText(url).then(() => setMsg(conTexto ? 'El link también quedó copiado ✓' : 'Link copiado ✓ Pégalo en el sticker “Enlace” de tu historia.'), () => {})
    try {
      await navigator.share(conTexto ? { files: [imagen.file], text: texto } : { files: [imagen.file] })
    } catch (e) {
      if (e.name !== 'AbortError') setMsg('Tu teléfono no dejó compartirla. Guárdala y súbela desde tus fotos.')
    }
  }
  const copiar = async () => {
    try { await navigator.clipboard.writeText(url); setMsg('Link copiado ✓') } catch { window.prompt('Copia el link:', url) }
  }
  const soloLink = async () => {
    if (!navigator.share || !esCelular()) return copiar()
    try { await navigator.share({ title: product.name, url }) } catch { /* canceló */ }
  }

  return createPortal(
    <div className="comp-overlay" onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose() }}>
      <div className="comp" role="dialog" aria-modal="true" aria-label={`Compartir ${product.name}`}>
        <header className="comp-head">
          <h2>Compartir</h2>
          <button type="button" onClick={onClose} aria-label="Cerrar">✕</button>
        </header>
        <div className="comp-img">
          {imagen ? <img src={imagen.src} alt={`Imagen de ${product.name} para estados`} className={lista ? '' : 'is-old'} /> : <span>Creando imagen…</span>}
        </div>
        {!product.image && <div hidden ref={dibujo}><BottleArt name={product.name} brand={product.brand} /></div>}
        <div className="comp-actions">
          {conPrecio.length > 0 && (
            <label className="comp-size">Precio en la imagen
              <select value={size} onChange={(e) => setSize(e.target.value)}>
                {conPrecio.map((o) => <option key={o.size} value={o.size}>{priceLabel(o.price)} · {CORTOS[o.size] || o.size}</option>)}
                <option value="">Sin precio</option>
              </select>
            </label>
          )}
          {puede && <button type="button" className="comp-btn is-main" onClick={() => compartir(true)}>WhatsApp</button>}
          {puede && <button type="button" className="comp-btn is-main" onClick={() => compartir(false)}>Instagram, Facebook o TikTok</button>}
          <a className={`comp-btn ${puede ? '' : 'is-main'}`} href={lista ? imagen.src : undefined} download={imagen?.file.name} aria-disabled={!lista}>Guardar imagen</a>
          <button type="button" className="comp-btn" onClick={soloLink}>{esCelular() ? 'Enviar solo el link' : 'Copiar link'}</button>
          <p className="comp-msg" role="status">{msg}</p>
          <p className="comp-tip"><strong>WhatsApp:</strong> el link va en el texto. <strong>Instagram y Facebook:</strong> agrega el sticker “Enlace” y pega el link. <strong>TikTok:</strong> tus clientes entran con el código QR o la dirección de la imagen.</p>
        </div>
      </div>
    </div>,
    document.body,
  )
}
