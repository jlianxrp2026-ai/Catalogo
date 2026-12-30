// Reseñas de clientes.
//  GET               (público) → { resenas: [...] }: solo las publicadas, con el nombre abreviado
//  POST              (público) { nombre, texto, estrellas, perfume? } → queda pendiente hasta que se apruebe en el panel
//  GET ?panel=1      (clave del panel) → todas
//  POST ?panel=1     (clave del panel) { texto, nombre?, perfume? } → comentario sacado de una captura: se publica ya, sin estrellas
//  PUT / DELETE      (clave del panel) { id, estado } / { id }
import { randomUUID } from 'node:crypto'
import { dbConfigured, json, panelGuard, redis } from './_db.js'
import { allProducts } from './_catalogo.js'
import { pushToAll } from './_push.js'

const KEY = 'wf:resenas'
const MAX_PENDIENTES = 300
const linea = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
// Ni teléfonos ni correos en público, aunque el cliente los escriba
const sinDatos = (t) => t.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '').replace(/\+?\d(?:[\s.-]?\d){7,}/g, '').replace(/[ \t]{2,}/g, ' ').trim()
const limpiar = (v) => sinDatos(String(v ?? '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, 600))
const corto = (nombre) => {
  const [a, b] = sinDatos(nombre).split(' ')
  return a ? `${a}${b ? ` ${b[0].toUpperCase()}.` : ''}` : ''
}

async function todas() {
  const flat = (await redis('HGETALL', KEY)) || []
  const out = []
  for (let i = 1; i < flat.length; i += 2) {
    try { out.push(JSON.parse(flat[i])) } catch { /* registro dañado: se ignora */ }
  }
  return out.sort((a, b) => b.at.localeCompare(a.at))
}
const guardar = (r) => redis('HSET', KEY, r.id, JSON.stringify(r))
const esPanel = (request) => new URL(request.url).searchParams.get('panel') === '1'

async function overLimit(key, max, seconds) {
  const n = await redis('INCR', key)
  if (n === 1) await redis('EXPIRE', key, String(seconds))
  return n > max
}
async function leerPerfume(id) {
  if (id === undefined || id === null || id === '') return null
  return (await allProducts()).find((p) => p.id === id) || undefined
}

export async function GET(request) {
  if (esPanel(request)) return (await panelGuard(request)) || json({ resenas: await todas() })
  const lista = dbConfigured() ? await todas() : []
  const resenas = lista.filter((r) => r.estado === 'publicada').slice(0, 200)
    .map((r) => ({ id: r.id, nombre: corto(r.nombre), texto: r.texto, estrellas: r.estrellas, perfume: r.perfume, origen: r.origen, at: r.at.slice(0, 10) }))
  return Response.json({ resenas }, { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=30, stale-while-revalidate=60' } })
}

export async function POST(request) {
  const panel = esPanel(request)
  if (panel) {
    const blocked = await panelGuard(request)
    if (blocked) return blocked
  } else if (!dbConfigured()) return json({ error: 'Las reseñas no están disponibles por ahora.' }, 503)
  const raw = await request.text()
  if (raw.length > 5000) return json({ error: 'El comentario es muy largo.' }, 413)
  let b = null
  try { b = JSON.parse(raw) } catch { /* se rechaza abajo */ }
  if (!b || typeof b !== 'object') return json({ error: 'Datos inválidos' }, 400)
  if (b.sitio) return json({ ok: true }, 201) // casilla escondida: solo la llenan los robots

  const texto = limpiar(b.texto)
  const nombre = linea(b.nombre, 40)
  if (texto.length < (panel ? 3 : 10)) return json({ error: 'Cuéntanos un poco más en el comentario.' }, 400)
  if (!panel && nombre.length < 2) return json({ error: 'Escribe tu nombre.' }, 400)
  if (!panel && !(Number.isInteger(b.estrellas) && b.estrellas >= 1 && b.estrellas <= 5)) return json({ error: 'Elige cuántas estrellas le das.' }, 400)
  const perfume = await leerPerfume(b.perfume)
  if (perfume === undefined) return json({ error: 'Elige el perfume de la lista.' }, 400)

  if (!panel) {
    const ip = (request.headers.get('x-forwarded-for') || 'desconocida').split(',')[0].trim()
    if (await overLimit(`wf:resenas:ip:${ip}`, 5, 3600) || await overLimit('wf:resenas:hora', 40, 3600)) return json({ error: 'Ya recibimos varias reseñas. Intenta más tarde.' }, 429)
    if ((await todas()).filter((r) => r.estado === 'pendiente').length >= MAX_PENDIENTES) return json({ error: 'Intenta más tarde.' }, 429)
  }
  const r = {
    id: randomUUID(), nombre, texto, estrellas: panel ? null : b.estrellas, perfume: perfume?.id ?? null,
    origen: panel ? 'captura' : 'pagina', estado: panel ? 'publicada' : 'pendiente', at: new Date().toISOString(),
  }
  await guardar(r)
  if (panel) return json({ resenas: await todas() }, 201)
  await pushToAll({ title: `Reseña nueva: ${'★'.repeat(r.estrellas)}`, body: `${corto(nombre)}: ${texto.slice(0, 100)}`, tag: `resena-${r.id}` }).catch(() => {})
  return json({ ok: true }, 201)
}

async function buscar(request) {
  const blocked = await panelGuard(request)
  if (blocked) return { blocked }
  const b = await request.json().catch(() => null)
  const raw = b?.id && (await redis('HGET', KEY, String(b.id)))
  return raw ? { b, r: JSON.parse(raw) } : { blocked: json({ error: 'Esa reseña ya no existe.' }, 404) }
}

// El texto del cliente no se cambia: se publica como lo escribió, se oculta o se elimina
export async function PUT(request) {
  const { blocked, b, r } = await buscar(request)
  if (blocked) return blocked
  if (!['publicada', 'oculta'].includes(b.estado)) return json({ error: 'Datos inválidos' }, 400)
  await guardar({ ...r, estado: b.estado })
  return json({ resenas: await todas() })
}

export async function DELETE(request) {
  const { blocked, r } = await buscar(request)
  if (blocked) return blocked
  await redis('HDEL', KEY, r.id)
  return json({ resenas: await todas() })
}
