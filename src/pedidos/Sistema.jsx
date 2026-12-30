import { useEffect, useMemo, useState } from 'react'
import { SIZES } from '../data/cambios'
import { formatDate, formatQ, formatTime, dayOf } from './orders'
import { sugerir } from './sugerencias'

const NO_VA = 'no'
const MIN = 60 * 1000

export default function Sistema({ api, productos, orders, cloud }) {
  const { data, error, refresh, save } = api
  const [clave, setClave] = useState('')
  const [borrador, setBorrador] = useState({}) // idSistema → { id, size, on }
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t) }, [])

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
  const crearClave = () => {
    if (data.conectado && !window.confirm('La clave anterior dejará de servir y habrá que ponerla de nuevo en la PC de la tienda. ¿Crear otra?')) return
    run(async () => setClave((await save({ nuevaClave: true })).clave))
  }

  const pendientes = lista.filter((p) => !data.enlaces[p.id]).sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0) || a.nombre.localeCompare(b.nombre))
  const enlazados = lista.filter((p) => data.enlaces[p.id]).sort((a, b) => a.nombre.localeCompare(b.nombre))
  const de = (p) => {
    const s = sugeridos.get(p.id)
    return borrador[p.id] || { id: s.noVa ? NO_VA : s.opciones[0] ?? '', size: s.size, on: s.seguro || s.noVa }
  }
  const cambiar = (p, patch) => setBorrador((b) => ({ ...b, [p.id]: { ...de(p), ...patch } }))
  const listos = pendientes.filter((p) => de(p).on && de(p).id !== '')
  const guardar = () => run(() => save({ enlaces: Object.fromEntries(listos.map((p) => { const d = de(p); return [p.id, d.id === NO_VA ? NO_VA : { id: d.id, size: d.size }] })) }), `${listos.length} guardados ✓`)

  const conFactura = orders.filter((o) => data.facturas[o.id]?.factura)
  const conError = orders.filter((o) => data.facturas[o.id]?.error && o.status === 'entregado')
  const alDia = data.visto && now - Date.parse(data.visto) < 5 * MIN

  return (
    <section className="po-sis">
      <div className={`po-sis-estado ${alDia ? 'is-ok' : ''}`}>
        <strong>{alDia ? '● Conectado con la tienda' : data.visto ? '○ La tienda no está conectada' : '○ Todavía no se ha conectado'}</strong>
        <span>{data.visto ? `Última vez: ${formatDate(dayOf(data.visto))} ${formatTime(data.visto)}` : 'Crea la clave y ponla en la PC del sistema.'}</span>
        <button className="po-btn po-btn-ghost" disabled={busy} onClick={crearClave}>{data.conectado ? 'Crear otra clave' : 'Crear clave'}</button>
      </div>
      {clave && (
        <div className="po-banner">
          <span>Copia esta clave ahora: <strong>solo se muestra una vez</strong>. Ponla en la PC de la tienda y no la mandes por chat.</span>
          <code className="po-sis-clave">{clave}</code>
          <button className="po-btn po-btn-solid" onClick={async () => { try { await navigator.clipboard.writeText(clave); setMsg('Clave copiada ✓') } catch { setMsg('Selecciónala y cópiala a mano.') } }}>Copiar</button>
          <button className="po-link" onClick={() => setClave('')}>Ya la guardé</button>
        </div>
      )}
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
          <p className="po-help">Revisa que cada perfume del sistema sea el de la página. Los marcados son los que coinciden; los demás elígelos tú. Al enlazar, el precio y las existencias de la página pasan a ser los del sistema.</p>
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
                    <select aria-label={`Presentación de ${p.nombre}`} value={d.size} onChange={(e) => cambiar(p, { size: e.target.value })}>
                      {SIZES.map((x) => <option key={x}>{x}</option>)}
                    </select>
                  )}
                </li>
              )
            })}
          </ul>
          <div className="po-sis-guardar"><button className="po-btn po-btn-solid" disabled={busy || !listos.length} onClick={guardar}>{busy ? 'Guardando…' : `Guardar ${listos.length} marcados`}</button></div>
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
