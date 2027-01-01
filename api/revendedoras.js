// Solicitudes para ser revendedora (página /revendedoras).
//  POST    (público) { nombre, telefono, zona, redes, experiencia, mensaje, mayor, acepta, ref } → queda como "nueva"
//  GET     (clave del panel) → { solicitudes, siguiente, pagos }: `siguiente` es el próximo código libre
//  PUT     (clave del panel) { id, estado, codigo? } → "aceptada" necesita código (REV-001), que no se puede repetir
//  PUT     (clave del panel) { id, pagar: total } → marca pagada su comisión; se vuelve a calcular aquí y debe dar lo mismo
//  DELETE  (clave del panel) { pago } → deshace un pago marcado por error
//  DELETE  (clave del panel) { id } → borra sus datos; su código queda usado para no mezclar comisiones
import { randomUUID } from 'node:crypto'
import { allOrders, dbConfigured, json, panelGuard, redis } from './_db.js'
import { pushToAll } from './_push.js'
import { COMISION, cuentaDe } from '../src/lib/comisiones.js'
import { normalizarRef } from '../src/lib/referido.js'

const KEY = 'wf:revendedoras'
const CODIGOS = 'wf:revendedoras:codigos' // REV-001 → id de su solicitud
const PAGOS = 'wf:revendedoras:pagos' // id → { codigo, corte, pedidos, total, at }
const REGLAMENTO = '2027-01' // versión que se mostró al aceptar: cambiarla si cambia el texto de la página
const MAX_NUEVAS = 500
const REDES = ['WhatsApp', 'Facebook', 'Instagram', 'TikTok']
const ESTADOS = ['nueva', 'contactada', 'aceptada', 'descartada']
const linea = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max)

async function todas(key = KEY) {
  const flat = (await redis('HGETALL', key)) || []
  const out = []
  for (let i = 1; i < flat.length; i += 2) {
    try { out.push(JSON.parse(flat[i])) } catch { /* registro dañado: se ignora */ }
  }
  return out.sort((a, b) => b.at.localeCompare(a.at))
}
async function lista() {
  const flat = (await redis('HGETALL', CODIGOS)) || []
  const ultimo = Math.max(0, ...flat.filter((_, i) => i % 2 === 0).map((c) => Number(c.slice(4)) || 0))
  return json({ solicitudes: await todas(), siguiente: normalizarRef(`REV-${ultimo + 1}`), pagos: await todas(PAGOS) })
}
const guardar = (s) => redis('HSET', KEY, s.id, JSON.stringify(s))

async function overLimit(key, max, seconds) {
  const n = await redis('INCR', key)
  if (n === 1) await redis('EXPIRE', key, String(seconds))
  return n > max
}

export async function GET(request) {
  return (await panelGuard(request)) || lista()
}

// Si algo falla al guardar, queda en los registros de Vercel y la interesada recibe un mensaje claro
export async function POST(request) {
  try { return await recibir(request) } catch (err) {
    console.error('Solicitud de revendedora no guardada:', err)
    return json({ error: 'No se pudo guardar tu solicitud. Intenta de nuevo o escríbenos al 3115-8711.' }, 500)
  }
}

async function recibir(request) {
  if (!dbConfigured()) return json({ error: 'No se pudo enviar. Escríbenos al 3115-8711.' }, 503)
  const raw = await request.text()
  if (raw.length > 5000) return json({ error: 'El mensaje es muy largo.' }, 413)
  let b = null
  try { b = JSON.parse(raw) } catch { /* se rechaza abajo */ }
  if (!b || typeof b !== 'object') return json({ error: 'Datos inválidos' }, 400)
  if (b.sitio) return json({ ok: true }, 201) // casilla escondida: solo la llenan los robots

  const nombre = linea(b.nombre, 80)
  const telefono = linea(b.telefono, 20)
  const zona = linea(b.zona, 100)
  const digitos = telefono.replace(/\D/g, '').length
  if (nombre.length < 3) return json({ error: 'Escribe tu nombre y apellido.' }, 400)
  if (digitos < 8 || digitos > 15) return json({ error: 'Revisa tu número de WhatsApp.' }, 400)
  if (zona.length < 3) return json({ error: 'Escribe tu municipio y departamento.' }, 400)
  if (b.mayor !== true) return json({ error: 'Para participar debes tener 18 años o más.' }, 400)
  if (b.acepta !== true) return json({ error: 'Lee el reglamento y marca que estás de acuerdo.' }, 400)

  const ip = (request.headers.get('x-forwarded-for') || 'desconocida').split(',')[0].trim()
  if (await overLimit(`wf:revendedoras:ip:${ip}`, 5, 3600) || await overLimit('wf:revendedoras:hora', 60, 3600)
    || (await todas()).filter((s) => s.estado === 'nueva').length >= MAX_NUEVAS) return json({ error: 'Recibimos muchas solicitudes. Intenta más tarde o escríbenos al 3115-8711.' }, 429)

  const s = {
    id: randomUUID(), nombre, telefono, zona,
    redes: REDES.filter((r) => Array.isArray(b.redes) && b.redes.includes(r)),
    experiencia: linea(b.experiencia, 200),
    mensaje: String(b.mensaje ?? '').trim().slice(0, 500),
    ref: normalizarRef(b.ref), reglamento: REGLAMENTO, estado: 'nueva', codigo: '', at: new Date().toISOString(),
  }
  await guardar(s)
  await pushToAll({ title: '🤝 Quiere ser revendedora', body: `${nombre} · ${zona}`, url: '/pedidos/#revendedoras', tag: `revendedora-${s.id}` }).catch(() => {})
  return json({ ok: true }, 201)
}

async function buscar(b) {
  const raw = b?.id && (await redis('HGET', KEY, String(b.id)))
  return raw ? { s: JSON.parse(raw) } : { blocked: json({ error: 'Esa solicitud ya no existe.' }, 404) }
}

// Solo un pago a la vez por revendedora: dos equipos tocando el botón no la pagan doble
async function pagar(s, esperado) {
  const candado = `wf:revendedoras:pagando:${s.id}`
  if (!(await redis('SET', candado, '1', 'NX', 'EX', '20'))) return json({ error: 'Ese pago se está guardando. Espera unos segundos.' }, 409)
  try {
    const c = cuentaDe(s, await allOrders(), await todas(PAGOS))
    if (!c.totalPorPagar || c.totalPorPagar !== esperado) return json({ error: 'La comisión cambió mientras la veías. Revisa el total y vuelve a marcarla.' }, 409)
    const pago = { id: randomUUID(), codigo: s.codigo, corte: c.corte, tarifa: COMISION, pedidos: c.porPagar, total: c.totalPorPagar, at: new Date().toISOString() }
    await redis('HSET', PAGOS, pago.id, JSON.stringify(pago))
  } finally { await redis('DEL', candado) }
  return lista()
}

export async function PUT(request) {
  const sinClave = await panelGuard(request)
  if (sinClave) return sinClave
  const b = await request.json().catch(() => null)
  const { blocked, s } = await buscar(b)
  if (blocked) return blocked
  if (b.pagar !== undefined) return pagar(s, b.pagar)
  if (!ESTADOS.includes(b.estado)) return json({ error: 'Datos inválidos' }, 400)
  let { codigo } = s
  // El código se da una sola vez: si sale y vuelve a entrar, conserva el suyo
  if (b.estado === 'aceptada' && !codigo) {
    codigo = normalizarRef(b.codigo)
    if (!/^REV-\d+$/.test(codigo) || codigo === 'REV-000') return json({ error: 'El código debe ser como REV-001.' }, 400)
    if (!(await redis('HSETNX', CODIGOS, codigo, s.id))) return json({ error: `El código ${codigo} ya se usó. Elige otro.` }, 409)
  }
  // Mientras está de baja su código no gana comisión
  let { bajas = [] } = s
  const ahora = new Date().toISOString()
  if (s.estado === 'aceptada' && b.estado !== 'aceptada') bajas = [...bajas, { desde: ahora }]
  else if (b.estado === 'aceptada') bajas = bajas.map((x) => (x.hasta ? x : { ...x, hasta: ahora }))
  await guardar({ ...s, estado: b.estado, codigo, bajas })
  return lista()
}

export async function DELETE(request) {
  const sinClave = await panelGuard(request)
  if (sinClave) return sinClave
  const b = await request.json().catch(() => null)
  if (b?.pago) { await redis('HDEL', PAGOS, String(b.pago)); return lista() }
  const { blocked, s } = await buscar(b)
  if (blocked) return blocked
  if (s.codigo) {
    const c = cuentaDe(s, await allOrders(), await todas(PAGOS))
    const debe = c.totalPorPagar + c.totalEnCurso
    if (debe) return json({ error: `Todavía se le deben Q${debe} de comisión. Págale antes de borrar sus datos.` }, 409)
  }
  await redis('HDEL', KEY, s.id)
  return lista()
}
