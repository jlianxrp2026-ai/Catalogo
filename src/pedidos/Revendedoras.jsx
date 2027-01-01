import { useEffect, useState } from 'react'
import { conRef } from '../lib/referido'
import { SITIO, TIENDA } from '../data/tienda'
import { cartaDe } from './carta'
import Comisiones from './Comisiones'
import { dayOf, formatDate, orderTotal, waLink, formatQ } from './orders'

const primer = (n) => n.split(' ')[0]
const linkDe = (codigo) => conRef(`${SITIO}/`, codigo)
const invitacion = (s) => `Hola ${primer(s.nombre)} 👋, te escribimos de World of Mia. Recibimos tu solicitud para ser revendedor. ¿Qué día puedes pasar a la tienda para contarte todo?\n\n📍 ${TIENDA.direccion}\n🕘 ${TIENDA.horario.join(' · ')}`
const bienvenida = (s) => `¡Te damos la bienvenida, ${primer(s.nombre)}! ✨ Ya eres revendedor oficial de World of Mia.\n\nTu código: *${s.codigo}*\nTu link: ${linkDe(s.codigo)}\n\nCompártelo en tus estados y redes. Cuando alguien compre con él, la venta queda a tu nombre.`

function Tarjeta({ s, siguiente, orders, busy, run, pdf }) {
  const bajar = (file) => {
    const url = URL.createObjectURL(file)
    Object.assign(document.createElement('a'), { href: url, download: file.name }).click()
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  }
  const verPDF = () => {
    const file = pdf.crearPDF(s)
    const url = URL.createObjectURL(file)
    if (!window.open(url, '_blank')) bajar(file)
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  }
  const enviar = window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [new File([''], 'a.pdf', { type: 'application/pdf' })] })
  const guardarPDF = async () => {
    const file = pdf.crearPDF(s)
    if (!enviar) return bajar(file)
    try { await navigator.share({ files: [file] }) } catch (e) { if (e.name !== 'AbortError') bajar(file) }
  }
  const [codigo, setCodigo] = useState('') // vacío = el siguiente libre
  const suyos = s.codigo ? orders.filter((o) => o.ref === s.codigo && o.status !== 'cancelado') : []
  const wa = (texto) => waLink(s.telefono, texto)
  const copiar = async () => { try { await navigator.clipboard.writeText(linkDe(s.codigo)) } catch { window.prompt('Copia el link:', linkDe(s.codigo)) } }
  return (
    <li>
      <span className="po-res-de"><strong>{s.nombre}</strong>{s.codigo && <span className="po-chip ch-ref">{s.codigo}</span>}<small>{s.telefono} · {s.zona} · {formatDate(dayOf(s.at))}</small></span>
      <p>{cartaDe(s).join(' ')}{s.ref && ` (Invitación de ${s.ref})`}</p>
      {s.estado === 'aceptada' && <p><strong>{suyos.length} {suyos.length === 1 ? 'pedido' : 'pedidos'}</strong> con su código · {formatQ(suyos.reduce((n, o) => n + orderTotal(o), 0))} en ventas</p>}
      <div className="po-res-botones">
        <button className="po-btn po-btn-ghost" disabled={!pdf} onClick={verPDF}>Ver PDF</button>
        <button className="po-link" disabled={!pdf} onClick={guardarPDF}>{enviar ? 'Compartir PDF' : 'Descargar PDF'}</button>
      </div>
      <div className="po-res-botones">
        {s.estado === 'aceptada' ? (
          <>
            <a className="po-btn po-btn-solid" href={wa(bienvenida(s))} target="_blank" rel="noopener noreferrer">Mandar bienvenida y link</a>
            <button className="po-btn po-btn-ghost" onClick={copiar}>Copiar su link</button>
            <button className="po-link" disabled={busy} onClick={() => { if (window.confirm(`¿Dar de baja a ${s.nombre}? Su código queda guardado.`)) run('PUT', { id: s.id, estado: 'descartada' }, 'Quedó de baja') }}>Dar de baja</button>
          </>
        ) : (
          <>
            <a className="po-btn po-btn-ghost" href={wa(invitacion(s))} target="_blank" rel="noopener noreferrer" onClick={() => { if (s.estado === 'nueva') run('PUT', { id: s.id, estado: 'contactada' }, 'Quedó como contactada') }}>Invitar por WhatsApp</a>
            {!s.codigo && <label className="po-rev-codigo">Código<input value={codigo} placeholder={siguiente} maxLength="8" onChange={(e) => setCodigo(e.target.value)} /></label>}
            <button className="po-btn po-btn-solid" disabled={busy} onClick={() => { if (window.confirm(`¿${s.nombre} ya firmó el reglamento en la tienda?`)) run('PUT', { id: s.id, estado: 'aceptada', codigo: codigo || siguiente }, 'Aceptada ✓ Ya puedes mandarle su link') }}>Aceptar</button>
            {s.estado !== 'descartada' && <button className="po-link" disabled={busy} onClick={() => run('PUT', { id: s.id, estado: 'descartada' }, 'Quedó en descartadas')}>Descartar</button>}
            {s.estado === 'descartada' && <button className="po-link" disabled={busy} onClick={() => { if (window.confirm('¿Borrar sus datos? No se pueden recuperar.')) run('DELETE', { id: s.id }, 'Datos borrados') }}>Borrar datos</button>}
          </>
        )}
      </div>
    </li>
  )
}

export default function Revendedoras({ api, orders, cloud }) {
  const { datos, error, refresh, hacer } = api
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  // La librería del PDF se carga al abrir esta pestaña: así el PDF se abre al instante al tocar el botón
  const [pdf, setPdf] = useState(null)
  useEffect(() => { import('./solicitud-pdf').then(setPdf, () => setMsg('No se pudo preparar el PDF. Recarga la página.')) }, [])
  if (!cloud) return <p className="po-banner">Las solicitudes necesitan la base de datos en la nube. Ábrelas desde la página publicada.</p>
  if (!datos) return error ? <p className="po-alert" role="alert">{error} <button className="po-link" onClick={refresh}>Reintentar</button></p> : <p className="po-help">Cargando…</p>

  const run = async (method, body, ok) => {
    setBusy(true)
    try { await hacer(method, body); setMsg(ok) } catch (e) { setMsg(e.message) }
    setBusy(false)
  }
  const copiar = async () => {
    const url = `${SITIO}/revendedores`
    try { await navigator.clipboard.writeText(url); setMsg('Link copiado ✓ Publícalo en tus redes para recibir solicitudes.') } catch { window.prompt('Copia el link:', url) }
  }
  const grupo = (titulo, estado, vacio) => {
    const lista = datos.solicitudes.filter((s) => s.estado === estado)
    if (!lista.length && !vacio) return null
    return (
      <section>
        <h2 className="po-sis-titulo">{titulo} <em>{lista.length}</em></h2>
        {!lista.length && <p className="po-help">{vacio}</p>}
        <ul className="po-res-lista">{lista.map((s) => <Tarjeta key={s.id} s={s} siguiente={datos.siguiente} orders={orders} busy={busy} run={run} pdf={pdf} />)}</ul>
      </section>
    )
  }
  return (
    <section className="po-res">
      <button className="po-btn po-btn-ghost" onClick={copiar}>Copiar link de la convocatoria</button>
      {msg && <p className="po-banner" role="status">{msg}</p>}
      {error && <p className="po-alert" role="alert">{error}</p>}
      <Comisiones datos={datos} orders={orders} busy={busy} run={run} />
      {grupo('Solicitudes nuevas', 'nueva', 'Cuando alguien llene el formulario de la página, aparece aquí.')}
      {grupo('Contactadas', 'contactada')}
      {grupo('Revendedores', 'aceptada')}
      {grupo('Descartadas y bajas', 'descartada')}
    </section>
  )
}
