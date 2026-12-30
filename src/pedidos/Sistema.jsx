import { useEffect, useMemo, useState } from 'react'
import { SIZES } from '../data/cambios'
import { formatDate, formatQ, formatTime, dayOf } from './orders'
import { sugerir } from './sugerencias'

const NO_VA = 'no'
const MIN = 60 * 1000

export default function Sistema({ api, productos, orders, cloud }) {
  const { data, error, refresh, save } = api
  const [borrador, setBorrador] = useState({}) // idSistema → { id, size, on }
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t) }, [])

  // Mientras no hay conexión se revisa seguido, para que el código de la PC salga pronto
  const alDia = Boolean(data?.visto) && now - Date.parse(data.visto) < 5 * MIN
  useEffect(() => {
    if (!cloud || alDia) return
    const t = setInterval(() => { if (!document.hidden) refresh() }, 5000)
    return () => clearInterval(t)
  }, [cloud, alDia, refresh])

  const perfumes = useMemo(() => [...productos].sort((a, b) => a.name.localeCompare(b.name)), [productos])
  const byId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos])
  const lista = data?.productos
  const sugeridos = useMemo(() => new Map((lista || []).map((p) => [p.id, sugerir(p, productos)])), [lista, productos])

  if (!cloud) return <p className="po-banner">El enlace con el sistema necesita la base de datos en la nube. Ábrelo desde la página publicada.</p>
  if (!data) return error ? <p className="po-alert" role="alert">{error} <button className="po-link" onClick={refresh}>Reintentar</button></p> : <p className="po-help">Cargando…</p>

  const run = async (fn, ok) => {
    setBusy(true)
    setMsg('')
    try { await fn(); setMsg(ok || '') } catch (e) { setMsg(e.message) }
    setBusy(false)
  }
  const aceptar = (codigo) => run(() => save({ aceptar: codigo }), 'PC aceptada ✓ En uno o dos minutos llegan las existencias.')
  const desconectar = () => {
    if (window.confirm('La página dejará de recibir existencias y de crear facturas hasta conectar la PC de nuevo. ¿Desconectar?')) run(() => save({ desconectar: true }), 'PC desconectada')
  }

  const pendientes = lista.filter((p) => !data.enlaces[p.id]).sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0) || a.nombre.localeCompare(b.nombre))
  const enlazados = lista.filter((p) => data.enlaces[p.id]).sort((a, b) => a.nombre.localeCompare(b.nombre))
  const de = (p) => {
    const s = sugeridos.get(p.id)
    return borrador[p.id] || { id: s.noVa ? NO_VA : s.seguro ? s.opciones[0] : '', size: s.size, on: s.seguro || s.noVa }
  }
  const cambiar = (p, patch) => setBorrador((b) => ({ ...b, [p.id]: { ...de(p), ...patch } }))
  const listos = pendientes.filter((p) => de(p).on && de(p).id !== '')
  const guardar = (cuales) => run(() => save({ enlaces: Object.fromEntries(cuales.map((p) => { const d = de(p); return [p.id, d.id === NO_VA ? NO_VA : { id: d.id, size: d.size }] })) }), cuales.length === 1 ? `${cuales[0].nombre}: guardado ✓` : `${cuales.length} guardados ✓`)

  const conFactura = orders.filter((o) => data.facturas[o.id]?.factura)
  const conError = orders.filter((o) => data.facturas[o.id]?.error && o.status === 'entregado')

  return (
    <section className="po-sis">
      <div className={`po-sis-estado ${alDia ? 'is-ok' : ''}`}>
        <strong>{alDia ? '● Conectado con la tienda' : data.visto ? '○ La tienda no está conectada' : '○ Todavía no se ha conectado'}</strong>
        <span>{data.visto ? `Última vez: ${formatDate(dayOf(data.visto))} ${formatTime(data.visto)}` : 'Abre Configurar_ENLACE_WEB en la PC del sistema y acéptala aquí.'}</span>
        {data.conectado && <button className="po-link" disabled={busy} onClick={desconectar}>Desconectar</button>}
      </div>
      {data.solicitudes.map((c) => (
        <div className="po-banner po-sis-pide" key={c}>
          <span><strong>Una PC quiere conectarse</strong>Acepta solo si la PC del sistema muestra este mismo código:</span>
          <code>{c.slice(0, 3)} {c.slice(3)}</code>
          <button className="po-btn po-btn-solid" disabled={busy} onClick={() => aceptar(c)}>Aceptar</button>
        </div>
      ))}
      {msg && <p className="po-banner" role="status">{msg}</p>}
      {error && <p className="po-alert" role="alert">{error}</p>}

      {conError.length > 0 && (
        <div className="po-alert">
          <strong>Pedidos entregados sin factura</strong>
          <ul className="po-sis-errores">{conError.map((o) => <li key={o.id}>#{o.number} · {o.customer.name}: {data.facturas[o.id].error}</li>)}</ul>
        </div>
      )}

      {pendientes.length > 0 && (
        <>
          <h2 className="po-sis-titulo">Por enlazar <em>{pendientes.length}</em></h2>
          <p className="po-help">Revisa que cada perfume del sistema sea el de la página. Los marcados son los que coinciden. En los demás elige el perfume y el tamaño, y toca Guardar. Al enlazar, el precio y las existencias de la página pasan a ser los del sistema.</p>
          <ul className="po-sis-lista">
            {pendientes.map((p) => {
              const d = de(p)
              const s = sugeridos.get(p.id)
              return (
                <li key={p.id} className={d.on ? 'is-on' : ''}>
                  <label className="po-sis-nombre">
                    <input type="checkbox" checked={d.on} disabled={d.id === ''} onChange={(e) => cambiar(p, { on: e.target.checked })} />
                    <span><strong>{p.nombre}</strong><small>{formatQ(p.precio)} · {p.stock ? `${p.stock} en la tienda` : 'agotado'}</small></span>
                  </label>
                  <select aria-label={`Perfume de la página para ${p.nombre}`} value={d.id} onChange={(e) => { const v = e.target.value; cambiar(p, { id: v === '' || v === NO_VA ? v : Number(v), on: v !== '' }) }}>
                    <option value="">— Elegir —</option>
                    <option value={NO_VA}>No va en la página</option>
                    {s.opciones.length > 0 && <optgroup label="Parecidos">{s.opciones.map((id) => <option key={id} value={id}>{byId.get(id).name}{byId.get(id).brand && ` (${byId.get(id).brand})`}</option>)}</optgroup>}
                    <optgroup label="Todos">{perfumes.filter((x) => !s.opciones.includes(x.id)).map((x) => <option key={x.id} value={x.id}>{x.name}{x.brand && ` (${x.brand})`}</option>)}</optgroup>
                  </select>
                  {d.id !== '' && d.id !== NO_VA && (
                    <select aria-label={`Presentación de ${p.nombre}`} value={d.size} onChange={(e) => cambiar(p, { size: e.target.value, on: true })}>
                      {SIZES.map((x) => <option key={x}>{x}</option>)}
                    </select>
                  )}
                  <button className="po-btn po-btn-ghost" disabled={busy || d.id === ''} aria-label={`Guardar ${p.nombre}`} onClick={() => guardar([p])}>Guardar</button>
                </li>
              )
            })}
          </ul>
          <div className="po-sis-guardar"><button className="po-btn po-btn-solid" disabled={busy || !listos.length} onClick={() => guardar(listos)}>{busy ? 'Guardando…' : `Guardar ${listos.length} marcados`}</button></div>
        </>
      )}

      {enlazados.length > 0 && (
        <details className="po-sis-hechos">
          <summary>Ya enlazados ({enlazados.length})</summary>
          <ul>
            {enlazados.map((p) => {
              const [id, size] = data.enlaces[p.id].split('|')
              return (
                <li key={p.id}>
                  <span><strong>{p.nombre}</strong><small>{id === NO_VA ? 'No va en la página' : `${byId.get(Number(id))?.name || 'Perfume borrado'} · ${size}`}</small></span>
                  <button className="po-link" disabled={busy} onClick={() => run(() => save({ enlaces: { [p.id]: null } }))}>Quitar</button>
                </li>
              )
            })}
          </ul>
        </details>
      )}
      <p className="po-help">{conFactura.length > 0 && `${conFactura.length} pedidos web ya tienen factura. `}Al marcar <strong>Entregado</strong> un pedido de la página, el sistema crea la factura en uno o dos minutos. Si la tienda está apagada, se hace al encenderla.</p>
    </section>
  )
}
