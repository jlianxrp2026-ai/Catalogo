import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useProductos } from '../lib/existencias'
import { useReveal } from '../lib/motion'
import { enviarResena, useResenas } from '../lib/resenas'
import './resenas.css'

const TANDA = 6
const Estrellas = ({ n }) => <span className="res-stars" role="img" aria-label={`${n} de 5 estrellas`}>{'★'.repeat(n)}<i>{'★'.repeat(5 - n)}</i></span>
const mes = (at) => new Date(`${at}T12:00:00`).toLocaleDateString('es-GT', { month: 'long', year: 'numeric' })

function Tarjeta({ r, perfume, onOpen }) {
  return (
    <figure className="res-card">
      {r.estrellas && <Estrellas n={r.estrellas} />}
      <blockquote>{r.texto}</blockquote>
      <figcaption>
        <strong>{r.nombre || 'Cliente'}</strong>
        <span>{r.origen === 'captura' ? 'Nos escribió por mensaje' : 'Reseña en la página'} · {mes(r.at)}</span>
        {perfume && (onOpen ? <button type="button" className="link-btn" onClick={() => onOpen(perfume)}>{perfume.name} →</button> : <span>{perfume.name}</span>)}
      </figcaption>
    </figure>
  )
}

// Formulario para que el cliente deje su reseña. Queda pendiente hasta que la tienda la aprueba.
export function DejarResena({ perfume, onClose }) {
  const productos = useProductos()
  const [form, setForm] = useState({ nombre: '', texto: '', sitio: '' })
  const [estrellas, setEstrellas] = useState(0)
  const [cual, setCual] = useState('')
  const [estado, setEstado] = useState('') // '' | 'enviando' | 'listo'
  const [error, setError] = useState('')
  const opciones = useMemo(() => new Map(productos.map((p) => [`${p.name}${p.brand ? ` (${p.brand})` : ''}`, p.id])), [productos])
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  useEffect(() => {
    const cerrar = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    window.addEventListener('keydown', cerrar, true)
    return () => window.removeEventListener('keydown', cerrar, true)
  }, [onClose])

  const enviar = async (e) => {
    e.preventDefault()
    if (!estrellas) return setError('Elige cuántas estrellas le das.')
    if (!perfume && cual && !opciones.has(cual)) return setError('Elige el perfume de la lista, o deja esa casilla vacía.')
    setEstado('enviando')
    setError('')
    try {
      await enviarResena({ ...form, estrellas, perfume: perfume?.id ?? opciones.get(cual) ?? null })
      setEstado('listo')
    } catch (err) { setError(err.message); setEstado('') }
  }

  return createPortal(
    <div className="res-overlay" onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose() }}>
      <div className="res-form" role="dialog" aria-modal="true" aria-label="Dejar una reseña">
        <header>
          <h2>{estado === 'listo' ? '¡Gracias!' : 'Cuéntanos tu experiencia'}</h2>
          <button type="button" onClick={onClose} aria-label="Cerrar">✕</button>
        </header>
        {estado === 'listo' ? (
          <>
            <p>Recibimos tu reseña. La revisamos y pronto aparecerá en la página.</p>
            <button type="button" className="btn btn-solid" onClick={onClose}>Listo</button>
          </>
        ) : (
          <form onSubmit={enviar}>
            <fieldset className="res-pick">
              <legend>{perfume ? `¿Qué te pareció ${perfume.name}?` : '¿Cómo te fue?'}</legend>
              {[1, 2, 3, 4, 5].map((n) => (
                <label key={n} className={n <= estrellas ? 'on' : ''}><input type="radio" name="estrellas" value={n} checked={estrellas === n} onChange={() => { setEstrellas(n); setError('') }} aria-label={`${n} ${n === 1 ? 'estrella' : 'estrellas'}`} />★</label>
              ))}
            </fieldset>
            {!perfume && (
              <label>Perfume (opcional)
                <input list="res-perfumes" value={cual} onChange={(e) => setCual(e.target.value)} placeholder="Escribe y elige, o déjalo vacío" autoComplete="off" />
                <datalist id="res-perfumes">{[...opciones.keys()].map((n) => <option key={n} value={n} />)}</datalist>
              </label>
            )}
            <label>Tu comentario
              <textarea rows="4" required minLength="10" maxLength="600" value={form.texto} onChange={set('texto')} placeholder="El aroma, cuánto dura, el envío, la atención…" />
            </label>
            <label>Tu nombre
              <input required minLength="2" maxLength="40" value={form.nombre} onChange={set('nombre')} autoComplete="given-name" />
              <small>Se muestra tu primer nombre y una inicial. No escribas teléfono ni correo.</small>
            </label>
            <input className="res-trampa" name="sitio" tabIndex={-1} autoComplete="off" aria-hidden="true" value={form.sitio} onChange={set('sitio')} />
            {error && <p className="res-error" role="alert">{error}</p>}
            <button className="btn btn-solid" disabled={estado === 'enviando'}>{estado === 'enviando' ? 'Enviando…' : 'Enviar reseña'}</button>
          </form>
        )}
      </div>
    </div>,
    document.body,
  )
}

export function ResenasSection({ onOpen }) {
  const resenas = useResenas()
  const productos = useProductos()
  const ref = useReveal()
  const [limit, setLimit] = useState(TANDA)
  // worldofmiagt.com/#opinar abre el formulario: es el link para pedir reseñas
  const [abierto, setAbierto] = useState(() => window.location.hash === '#opinar')
  const cerrar = () => {
    setAbierto(false)
    if (window.location.hash === '#opinar') window.history.replaceState(null, '', window.location.pathname)
  }
  const byId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos])
  const notas = resenas.filter((r) => r.estrellas)
  return (
    <section id="resenas" className="section" ref={ref}>
      <header className="section-head" data-reveal>
        <span className="eyebrow">Reseñas</span>
        <h2 className="section-title">Lo que dicen nuestros clientes</h2>
        {notas.length >= 3
          ? <p className="section-sub">{(notas.reduce((s, r) => s + r.estrellas, 0) / notas.length).toFixed(1)} de 5 estrellas en {notas.length} reseñas de la página.</p>
          : !resenas.length && <p className="section-sub">¿Ya compraste con nosotros? Sé de los primeros en contar tu experiencia.</p>}
      </header>
      {resenas.length > 0 && <div className="res-grid">{resenas.slice(0, limit).map((r) => <Tarjeta key={r.id} r={r} perfume={byId.get(r.perfume)} onOpen={onOpen} />)}</div>}
      <div className="res-actions">
        {limit < resenas.length && <button className="btn btn-ghost" onClick={() => setLimit((l) => l + TANDA)}>Ver más reseñas</button>}
        <button className="btn btn-solid" onClick={() => setAbierto(true)}>Dejar mi reseña</button>
      </div>
      {abierto && <DejarResena onClose={cerrar} />}
    </section>
  )
}

// Dentro de la ficha de un perfume
export function ResenasPerfume({ product }) {
  const lista = useResenas().filter((r) => r.perfume === product.id)
  const [abierto, setAbierto] = useState(false)
  return (
    <section>
      <h4 className="fragrantica-section-title"><span>★</span> Reseñas</h4>
      {lista.length > 0 ? <div className="res-list">{lista.slice(0, 5).map((r) => <Tarjeta key={r.id} r={r} />)}</div> : <p className="res-vacio">Todavía no hay reseñas de este perfume.</p>}
      <button className="btn btn-ghost" onClick={() => setAbierto(true)}>¿Ya lo usaste? Deja tu reseña</button>
      {abierto && <DejarResena perfume={product} onClose={() => setAbierto(false)} />}
    </section>
  )
}
