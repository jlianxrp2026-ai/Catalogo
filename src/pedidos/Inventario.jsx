import { useCallback, useEffect, useMemo, useState } from 'react'
import { readKey } from './store'

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const ORIGINAL = 'Botella Completa (Original)'

async function call(method, body) {
  const res = await fetch('/api/inventario', {
    method,
    headers: { 'x-clave': readKey(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || 'No se pudo guardar')
  return data.stock
}

export default function Inventario({ productos, cloud }) {
  const [stock, setStock] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [query, setQuery] = useState('')
  const [name, setName] = useState('')
  const [size, setSize] = useState(ORIGINAL)
  const [qty, setQty] = useState(1)
  const product = useMemo(() => productos.find((p) => norm(p.name) === norm(name.trim())), [productos, name])

  const run = useCallback(async (method, body) => {
    setBusy(true)
    try { setStock(await call(method, body)); setError(''); return true } catch (e) {
      setError(e instanceof TypeError ? 'No hay conexión, intenta de nuevo.' : e.message)
      return false
    } finally { setBusy(false) }
  }, [])

  useEffect(() => {
    if (!cloud) return
    run('GET')
    const onFocus = () => run('GET')
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [cloud, run])

  if (!cloud) return <p className="po-banner">El inventario necesita la base de datos en la nube. Ábrelo desde la página publicada.</p>

  const add = async (e) => {
    e.preventDefault()
    const n = Math.floor(Number(qty))
    if (!product) return setError('Elige un perfume de la lista.')
    if (!(n > 0)) return setError('Escribe cuántas unidades llegaron.')
    if (await run('PUT', { name: product.name, size, delta: n })) { setName(''); setQty(1) }
  }

  const rows = (stock || [])
    .filter((r) => norm(`${r.name} ${r.size}`).includes(norm(query.trim())))
    .sort((a, b) => a.name.localeCompare(b.name) || a.size.localeCompare(b.size))
  const units = (stock || []).reduce((s, r) => s + r.qty, 0)
  const out = (stock || []).filter((r) => r.qty === 0).length

  return (
    <section className="po-inv">
      <form className="po-inv-add" onSubmit={add}>
        <label className="po-inv-name">Perfume
          <input list="po-inv-products" value={name} onChange={(e) => setName(e.target.value)} placeholder="Escribe para buscar…" />
          <datalist id="po-inv-products">
            {productos.map((p) => <option key={p.id} value={p.name}>{p.brand || p.category}</option>)}
          </datalist>
        </label>
        <label>Presentación
          <select value={size} onChange={(e) => setSize(e.target.value)}>
            {(product || productos[0]).options.map((o) => <option key={o.size}>{o.size}</option>)}
          </select>
        </label>
        <label className="po-inv-qty">Unidades
          <input type="number" min="1" step="1" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} />
        </label>
        <button className="po-btn po-btn-solid" disabled={busy || !name.trim()}>+ Agregar</button>
      </form>

      {error && <p className="po-alert" role="alert">{error}</p>}

      <div className="po-filters po-inv-filters">
        <label className="po-search">
          <span aria-hidden="true">⌕</span>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar en el inventario" type="search" />
        </label>
        <span className="po-inv-total">{units} unidad{units === 1 ? '' : 'es'}{out > 0 && ` · ${out} agotado${out === 1 ? '' : 's'}`}</span>
      </div>

      {stock === null ? <p className="po-help">Cargando inventario…</p> : rows.length === 0 ? (
        <div className="po-empty">
          <h2>{stock.length ? 'Nada por aquí' : 'Aún no hay inventario'}</h2>
          <p>{stock.length ? 'No hay perfumes con esa búsqueda.' : 'Agrega arriba los perfumes que tienes. En el catálogo saldrán primero, con la etiqueta “En existencia”.'}</p>
        </div>
      ) : (
        <ul className="po-inv-list">
          {rows.map((r) => (
            <li key={`${r.name}|${r.size}`} className={r.qty <= 2 ? 'is-out' : ''}>
              <div><strong>{r.name}</strong><small>{r.size}{r.qty === 0 ? ' · Agotado' : r.qty <= 2 && ' · Quedan pocas'}</small></div>
              <div className="po-inv-step">
                <button type="button" disabled={busy || r.qty === 0} onClick={() => run('PUT', { name: r.name, size: r.size, delta: -1 })} aria-label={`Quitar una unidad de ${r.name}`}>−</button>
                <b>{r.qty}</b>
                <button type="button" disabled={busy} onClick={() => run('PUT', { name: r.name, size: r.size, delta: 1 })} aria-label={`Sumar una unidad de ${r.name}`}>+</button>
              </div>
              <button type="button" className="po-icon-btn" disabled={busy} aria-label={`Quitar ${r.name} del inventario`}
                onClick={() => { if (window.confirm(`¿Quitar ${r.name} (${r.size}) del inventario?`)) run('DELETE', { name: r.name, size: r.size }) }}>✕</button>
            </li>
          ))}
        </ul>
      )}
      <p className="po-help">Se descuenta solo cuando un pedido pasa a Preparando, Listo o Entregado, y se devuelve si lo cancelas. El catálogo tarda alrededor de un minuto en actualizarse.</p>
    </section>
  )
}
