import { useEffect, useMemo, useState } from 'react'
import { SIZES } from '../data/cambios'
import { perfumePath } from '../lib/links'
import { formatQ } from './orders'
import { preparePhoto } from './inventario-store'

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const ORIGINAL = 'Botella Completa (Original)'
const POCAS = 2
const PAGE = 40
// Precios de siempre para un perfume nuevo; se pueden cambiar en la ficha
const PRECIOS_NUEVO = { 'DECANTS 10ML': 35, '60 ML (Genérico)': 135, '100 ML (Genérico)': 185 }

const Thumb = ({ src }) => (src ? <img className="po-inv-img" src={src} alt="" loading="lazy" decoding="async" /> : <span className="po-inv-img is-empty">Sin foto</span>)

export default function Inventario({ api, cloud }) {
  const { ready, error, productos, stock, cambios, refresh } = api
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('todos')
  const [limit, setLimit] = useState(PAGE)
  const [editing, setEditing] = useState(null) // id del perfume o 'nuevo'

  // Al abrir la pestaña y cada 15 s, para ver lo que descuentan los pedidos
  useEffect(() => {
    if (!cloud) return
    refresh()
    const t = setInterval(refresh, 15000)
    return () => clearInterval(t)
  }, [cloud, refresh])

  const rows = useMemo(() => productos.map((p) => {
    const sizes = stock.get(p.name)
    return { p, sizes, units: sizes ? [...sizes.values()].reduce((a, b) => a + b, 0) : 0, low: Boolean(sizes) && [...sizes.values()].some((q) => q <= POCAS) }
  }), [productos, stock])

  if (!cloud) return <p className="po-banner">El inventario necesita la base de datos en la nube. Ábrelo desde la página publicada.</p>
  if (!ready) {
    return error
      ? <p className="po-alert" role="alert">{error} <button className="po-link" onClick={refresh}>Reintentar</button></p>
      : <p className="po-help">Cargando inventario…</p>
  }

  const counts = { todos: rows.length, stock: rows.filter((r) => r.units > 0).length, pocas: rows.filter((r) => r.low).length }
  const words = norm(query).split(/\s+/).filter(Boolean)
  const visible = rows
    .filter((r) => (filter === 'todos' || (filter === 'stock' ? r.units > 0 : r.low)) && words.every((w) => norm(`${r.p.name} ${r.p.brand}`).includes(w)))
    .sort((a, b) => Number(Boolean(b.sizes)) - Number(Boolean(a.sizes)) || a.p.name.localeCompare(b.p.name))
  const product = productos.find((p) => p.id === editing)

  return (
    <section className="po-inv">
      <div className="po-filters">
        <label className="po-search">
          <span aria-hidden="true">⌕</span>
          <input value={query} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE) }} placeholder="Buscar perfume o marca" type="search" />
        </label>
        <button className="po-btn po-btn-solid" onClick={() => setEditing('nuevo')}>+ Perfume nuevo</button>
      </div>
      <div className="po-tabs">
        {[['todos', 'Todos'], ['stock', 'Con stock'], ['pocas', 'Pocos o agotados']].map(([k, l]) => (
          <button key={k} aria-pressed={filter === k} className={filter === k ? 'on' : ''} onClick={() => { setFilter(k); setLimit(PAGE) }}>{l}<em>{counts[k]}</em></button>
        ))}
      </div>
      {error && <p className="po-alert" role="alert">{error}</p>}

      {visible.length === 0 ? <div className="po-empty"><h2>Nada por aquí</h2><p>{query ? 'No hay perfumes con esa búsqueda.' : 'Toca un perfume en “Todos” y escribe cuántas unidades tienes.'}</p></div> : (
        <ul className="po-inv-list">
          {visible.slice(0, limit).map(({ p, sizes, units }) => {
            const original = p.options.find((o) => o.size === ORIGINAL)?.price
            return (
              <li key={p.id}>
                <button onClick={() => setEditing(p.id)}>
                  <Thumb src={p.image} />
                  <span className="po-inv-info">
                    <strong>{p.name}</strong>
                    <small>{p.brand || p.category}{typeof original === 'number' && ` · Original ${formatQ(original)}`}</small>
                  </span>
                  <span className={`po-inv-units ${!sizes ? '' : units === 0 ? 'is-out' : units <= POCAS ? 'is-few' : 'is-ok'}`}>{!sizes ? 'Sin stock' : units === 0 ? 'Agotado' : `${units} en stock`}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {visible.length > limit && <button className="po-btn po-btn-ghost" onClick={() => setLimit((l) => l + PAGE)}>Ver más ({visible.length - limit})</button>}
      <p className="po-help">El stock se descuenta solo cuando un pedido pasa a Preparando, Listo o Entregado, y se devuelve si lo cancelas. El catálogo tarda alrededor de un minuto en actualizarse.</p>

      {(editing === 'nuevo' || product) && (
        <ProductSheet key={editing} product={product} change={cambios.get(editing)} units={product && stock.get(product.name)} api={api} onClose={() => setEditing(null)} />
      )}
    </section>
  )
}

function ProductSheet({ product, change, units, api, onClose }) {
  const isNew = !product
  const editable = isNew || Boolean(change?.nuevo)
  const [info, setInfo] = useState(() => ({ name: '', brand: '', category: 'Árabes', subcategory: '', description: '', ...change?.nuevo }))
  // Valores al abrir la ficha: solo se manda lo que cambie
  const [initial] = useState(() => (product ? product.options : SIZES.map((size) => ({ size, price: PRECIOS_NUEVO[size] }))).map((o) => ({
    size: o.size,
    price: typeof o.price === 'number' ? String(o.price) : '',
    qty: units?.has(o.size) ? String(units.get(o.size)) : '',
  })))
  const [lines, setLines] = useState(initial)
  const [photo, setPhoto] = useState(undefined) // undefined = igual, null = volver a la original
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const copyLink = async () => {
    const url = window.location.origin + perfumePath(product)
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1600) } catch { window.prompt('Copia el link:', url) }
  }
  const [error, setError] = useState('')

  useEffect(() => {
    document.body.classList.add('modal-open')
    return () => document.body.classList.remove('modal-open')
  }, [])

  const set = (k) => (e) => setInfo((x) => ({ ...x, [k]: e.target.value }))
  const setLine = (i, patch) => setLines((l) => l.map((x, n) => (n === i ? { ...x, ...patch } : x)))
  const step = (i, d) => setLine(i, { qty: String(Math.max(0, (Number(lines[i].qty) || 0) + d)) })
  const image = photo || (photo === null ? null : product?.image)

  const pick = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try { setPhoto(await preparePhoto(file)); setError('') } catch { setError('No se pudo abrir esa foto. Prueba con una JPG o PNG.') }
  }

  const run = async (fn) => {
    setBusy(true)
    try { await fn(); onClose() } catch (err) { setError(err.message); setBusy(false) }
  }

  const submit = (e) => {
    e.preventDefault()
    if (editable && !info.name.trim()) return setError('Escribe el nombre del perfume.')
    const prices = {}
    const stock = {}
    for (const [i, l] of lines.entries()) {
      const was = initial[i]
      if (l.price !== was.price || (isNew && l.price)) {
        const n = l.price === '' ? null : Number(l.price)
        if (n !== null && !(n > 0)) return setError(`Revisa el precio de ${l.size}.`)
        prices[l.size] = n
      }
      if (l.qty !== was.qty) {
        const n = l.qty === '' ? null : Number(l.qty)
        if (n !== null && (!Number.isInteger(n) || n < 0)) return setError(`Revisa las unidades de ${l.size}.`)
        // Como suma o resta, para no pisar una venta que entre mientras la ficha está abierta
        stock[l.size] = n === null ? null : was.qty === '' ? { qty: n } : { delta: n - Number(was.qty) }
      }
    }
    return run(() => api.save({ id: product?.id, nuevo: editable ? info : undefined, prices, stock, photo }))
  }

  return (
    <div className="po-overlay">
      <form className="po-sheet" onSubmit={submit} role="dialog" aria-label={isNew ? 'Perfume nuevo' : product.name}>
        <header className="po-sheet-head">
          <h2>{isNew ? 'Perfume nuevo' : product.name}</h2>
          <button type="button" className="po-icon-btn" onClick={onClose} aria-label="Cerrar">✕</button>
        </header>
        <div className="po-sheet-body">
          <div className="po-inv-photo">
            <Thumb src={image} />
            <div>
              <label className="po-btn po-btn-ghost">{image ? 'Cambiar foto' : 'Subir foto'}<input type="file" accept="image/*" hidden onChange={pick} /></label>
              {photo ? <button type="button" className="po-link" onClick={() => setPhoto(undefined)}>Deshacer</button>
                : change?.foto && photo !== null && <button type="button" className="po-link" onClick={() => setPhoto(null)}>{editable ? 'Quitar foto' : 'Volver a la foto original'}</button>}
              {photo === null && <small>Se quita al guardar.</small>}
              {!isNew && <button type="button" className="po-link" onClick={copyLink}>{copied ? '✓ Link copiado' : 'Copiar link para compartir'}</button>}
            </div>
          </div>

          {editable && (
            <fieldset>
              <legend>Perfume</legend>
              <div className="po-grid2">
                <label>Nombre<input value={info.name} onChange={set('name')} maxLength={80} placeholder="Ej. Khamrah" /></label>
                <label>Marca<input value={info.brand} onChange={set('brand')} maxLength={50} placeholder="Ej. Lattafa" /></label>
                <label>Colección
                  <select value={info.category} onChange={set('category')}>{['Árabes', 'Diseñador', 'Nicho'].map((c) => <option key={c}>{c}</option>)}</select>
                </label>
                <label>Para
                  <select value={info.subcategory || ''} onChange={set('subcategory')}><option value="">Unisex</option><option>Damas</option><option>Caballeros</option></select>
                </label>
              </div>
              <label>Descripción<textarea rows={3} maxLength={600} value={info.description} onChange={set('description')} placeholder="A qué huele, para qué ocasión…" /></label>
            </fieldset>
          )}

          <fieldset>
            <legend>Precio y unidades</legend>
            <div className="po-inv-lines">
              {lines.map((l, i) => (
                <div key={l.size} className="po-inv-line">
                  <strong>{l.size}</strong>
                  <label>Precio Q
                    <input type="number" min="0" step="any" inputMode="decimal" value={l.price} onChange={(e) => setLine(i, { price: e.target.value })} placeholder="Cotizar" />
                  </label>
                  <div className="po-inv-step">
                    <button type="button" onClick={() => step(i, -1)} disabled={!(Number(l.qty) > 0)} aria-label={`Quitar una unidad de ${l.size}`}>−</button>
                    <input type="number" min="0" step="1" inputMode="numeric" value={l.qty} onChange={(e) => setLine(i, { qty: e.target.value })} placeholder="0" aria-label={`Unidades de ${l.size}`} />
                    <button type="button" onClick={() => step(i, 1)} aria-label={`Sumar una unidad de ${l.size}`}>+</button>
                  </div>
                </div>
              ))}
            </div>
            <p className="po-help">Si la presentación está enlazada en <strong>Sistema</strong>, su precio y sus unidades se cambian en el sistema de la tienda: lo que pongas aquí se reemplaza. Sin precio sale como “Cotizar”. Deja las unidades vacías en lo que no manejes en stock.</p>
          </fieldset>
          {error && <p className="po-error" role="alert">{error}</p>}
        </div>
        <footer className="po-sheet-foot">
          {change?.nuevo && <button type="button" className="po-link po-danger" disabled={busy} onClick={() => { if (window.confirm(`¿Borrar ${product.name} del catálogo? No se puede recuperar.`)) run(() => api.remove(product.id)) }}>Borrar</button>}
          <button type="button" className="po-btn po-btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="po-btn po-btn-solid" disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button>
        </footer>
      </form>
    </div>
  )
}
