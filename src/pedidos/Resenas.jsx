import { useMemo, useRef, useState } from 'react'
import { leerCaptura } from './captura'
import { dayOf, formatDate } from './orders'

const VACIO = { texto: '', nombre: '', perfume: '' }

function DesdeCaptura({ perfumes, onPublicar }) {
  const [foto, setFoto] = useState('')
  const [lineas, setLineas] = useState([]) // { t, on }
  const [form, setForm] = useState(null)
  const [estado, setEstado] = useState('')
  const [busy, setBusy] = useState(false)
  const turno = useRef(0)

  const abrir = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const n = ++turno.current
    if (foto) URL.revokeObjectURL(foto)
    setFoto(URL.createObjectURL(file))
    setLineas([])
    setForm(VACIO)
    setEstado('Leyendo la captura…')
    try {
      const leidas = await leerCaptura(file, (p) => { if (n === turno.current) setEstado(`Leyendo la captura… ${p}%`) })
      if (n !== turno.current) return
      setLineas(leidas.map((t) => ({ t, on: false })))
      setEstado(leidas.length ? '' : 'No encontré texto. Escribe el comentario tal como lo dijo el cliente.')
    } catch {
      if (n === turno.current) setEstado('No se pudo leer la captura. Escribe el comentario tal como lo dijo el cliente.')
    }
  }
  const cerrar = () => {
    turno.current++
    if (foto) URL.revokeObjectURL(foto)
    setFoto(''); setForm(null); setLineas([]); setEstado('')
  }
  const tocar = (i) => {
    const next = lineas.map((l, k) => (k === i ? { ...l, on: !l.on } : l))
    setLineas(next)
    setForm((f) => ({ ...f, texto: next.filter((l) => l.on).map((l) => l.t).join(' ') }))
  }
  const publicar = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      await onPublicar({ texto: form.texto, nombre: form.nombre, perfume: form.perfume === '' ? null : Number(form.perfume) })
      cerrar()
    } catch (err) { setEstado(err.message) }
    setBusy(false)
  }

  if (!form) {
    return (
      <div className="po-res-nueva">
        <label className="po-btn po-btn-solid">Subir captura<input type="file" accept="image/*" hidden onChange={abrir} /></label>
        <p className="po-help">La captura se lee en este dispositivo y no se guarda ni se publica: solo sale el comentario que elijas, sin teléfono ni foto.</p>
      </div>
    )
  }
  return (
    <form className="po-res-captura" onSubmit={publicar}>
      <img src={foto} alt="Captura elegida" />
      <div>
        {estado && <p className="po-banner" role="status">{estado}</p>}
        {lineas.length > 0 && (
          <>
            <p className="po-help"><strong>Toca solo lo que escribió el cliente.</strong> No elijas su nombre ni tus respuestas.</p>
            <div className="po-res-lineas">{lineas.map((l, i) => <button type="button" key={i} aria-pressed={l.on} className={l.on ? 'on' : ''} onClick={() => tocar(i)}>{l.t}</button>)}</div>
          </>
        )}
        <label>Comentario que se publica
          <textarea rows="4" maxLength="600" required value={form.texto} onChange={(e) => setForm({ ...form, texto: e.target.value })} />
          <small>Corrige solo errores de lectura, sin cambiar lo que dijo.</small>
        </label>
        <label>Primer nombre (opcional, si te dio permiso)
          <input maxLength="40" value={form.nombre} placeholder="Si lo dejas vacío: Cliente de WhatsApp" onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
        </label>
        <label>Perfume (opcional)
          <select value={form.perfume} onChange={(e) => setForm({ ...form, perfume: e.target.value })}>
            <option value="">La tienda en general</option>
            {perfumes.map((p) => <option key={p.id} value={p.id}>{p.name}{p.brand && ` (${p.brand})`}</option>)}
          </select>
        </label>
        <div className="po-res-botones">
          <button type="submit" className="po-btn po-btn-solid" disabled={busy || form.texto.trim().length < 3}>{busy ? 'Publicando…' : 'Publicar comentario'}</button>
          <button type="button" className="po-link" onClick={cerrar}>Cancelar</button>
        </div>
      </div>
    </form>
  )
}

export default function Resenas({ api, productos, cloud }) {
  const { resenas, error, refresh, hacer } = api
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const perfumes = useMemo(() => [...productos].sort((a, b) => a.name.localeCompare(b.name)), [productos])
  const nombrePerfume = useMemo(() => new Map(productos.map((p) => [p.id, p.name])), [productos])

  if (!cloud) return <p className="po-banner">Las reseñas necesitan la base de datos en la nube. Ábrelas desde la página publicada.</p>
  if (!resenas) return error ? <p className="po-alert" role="alert">{error} <button className="po-link" onClick={refresh}>Reintentar</button></p> : <p className="po-help">Cargando…</p>

  const run = async (method, body, ok) => {
    setBusy(true)
    try { await hacer(method, body); setMsg(ok) } catch (e) { setMsg(e.message) }
    setBusy(false)
  }
  const copiar = async () => {
    const url = `${window.location.origin}/#opinar`
    try { await navigator.clipboard.writeText(url); setMsg('Link copiado ✓ Mándaselo a tus clientes para que dejen su reseña.') } catch { window.prompt('Copia el link:', url) }
  }
  const eliminar = (r) => { if (window.confirm('¿Eliminar esta reseña? No se puede recuperar.')) run('DELETE', { id: r.id }, 'Reseña eliminada') }

  const grupo = (titulo, estado, vacio) => {
    const lista = resenas.filter((r) => r.estado === estado)
    if (!lista.length && !vacio) return null
    return (
      <section>
        <h2 className="po-sis-titulo">{titulo} <em>{lista.length}</em></h2>
        {!lista.length && <p className="po-help">{vacio}</p>}
        <ul className="po-res-lista">
          {lista.map((r) => (
            <li key={r.id}>
              <span className="po-res-de"><strong>{r.nombre || 'Cliente de WhatsApp'}</strong>{r.estrellas && <span aria-label={`${r.estrellas} de 5 estrellas`}>{'★'.repeat(r.estrellas)}{'☆'.repeat(5 - r.estrellas)}</span>}<small>{r.origen === 'captura' ? 'De una captura' : 'Desde la página'} · {formatDate(dayOf(r.at))}{r.perfume && ` · ${nombrePerfume.get(r.perfume) || 'Perfume borrado'}`}</small></span>
              <p>{r.texto}</p>
              <div className="po-res-botones">
                {estado !== 'publicada' && <button className="po-btn po-btn-solid" disabled={busy} onClick={() => run('PUT', { id: r.id, estado: 'publicada' }, 'Reseña publicada ✓')}>Publicar</button>}
                {estado !== 'oculta' && <button className="po-btn po-btn-ghost" disabled={busy} onClick={() => run('PUT', { id: r.id, estado: 'oculta' }, 'Reseña oculta')}>{estado === 'pendiente' ? 'No publicar' : 'Ocultar'}</button>}
                <button className="po-link" disabled={busy} onClick={() => eliminar(r)}>Eliminar</button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    )
  }

  return (
    <section className="po-res">
      <DesdeCaptura perfumes={perfumes} onPublicar={async (b) => { await hacer('POST', b); setMsg('Comentario publicado ✓ Sale en la página en menos de un minuto.') }} />
      <button className="po-btn po-btn-ghost" onClick={copiar}>Copiar link para pedir reseñas</button>
      {msg && <p className="po-banner" role="status">{msg}</p>}
      {error && <p className="po-alert" role="alert">{error}</p>}
      {grupo('Por revisar', 'pendiente', 'Cuando un cliente deje su reseña en la página, aparece aquí para que la apruebes.')}
      {grupo('Publicadas', 'publicada')}
      {grupo('Ocultas', 'oculta')}
    </section>
  )
}
