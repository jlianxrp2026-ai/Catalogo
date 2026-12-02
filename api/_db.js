// Base de datos de pedidos en Upstash Redis (se conecta desde Vercel → Storage).
// Usa la API REST de Upstash con fetch: no necesita librerías.
import { timingSafeEqual } from 'node:crypto'

const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN

export const ORDERS_KEY = 'wf:pedidos'
export const COUNTER_KEY = 'wf:pedidos:numero'

export const dbConfigured = () => Boolean(URL_ && TOKEN)

export async function redis(...command) {
  const res = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
  })
  const data = await res.json()
  if (!res.ok || data.error) throw new Error(data.error || `Redis ${res.status}`)
  return data.result
}

export async function allOrders() {
  const flat = (await redis('HGETALL', ORDERS_KEY)) || []
  const out = []
  for (let i = 1; i < flat.length; i += 2) {
    try { out.push(JSON.parse(flat[i])) } catch { /* registro dañado: se ignora */ }
  }
  return out
}

export async function saveOrder(order) {
  if (!order.number) order.number = await redis('INCR', COUNTER_KEY)
  else {
    // Mantiene el contador por encima de los números ya usados (p. ej. al subir pedidos locales)
    const current = Number(await redis('GET', COUNTER_KEY)) || 0
    if (order.number > current) await redis('SET', COUNTER_KEY, String(order.number))
  }
  await redis('HSET', ORDERS_KEY, order.id, JSON.stringify(order))
  return order
}

export const deleteOrder = (id) => redis('HDEL', ORDERS_KEY, id)

function safeEqual(a, b) {
  const x = Buffer.from(String(a || ''))
  const y = Buffer.from(String(b || ''))
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y)
}

// Clave del panel (PEDIDOS_CLAVE) y clave del agente / integraciones (AGENTE_CLAVE)
export function checkKey(request, envName) {
  const expected = process.env[envName]
  if (!expected) return false
  const url = new URL(request.url)
  const given = request.headers.get('x-clave') || request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') || url.searchParams.get('clave')
  return safeEqual(given, expected)
}

// Bloqueo de intentos: tras 8 claves incorrectas desde la misma conexión, 15 minutos de espera
const MAX_TRIES = 8
const LOCK_SECONDS = 15 * 60
const clientIp = (request) => (request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'desconocida').split(',')[0].trim()
const triesKey = (request, scope) => `wf:intentos:${scope}:${clientIp(request)}`

export async function isLocked(request, scope) {
  return (Number(await redis('GET', triesKey(request, scope))) || 0) >= MAX_TRIES
}
export async function registerFail(request, scope) {
  const key = triesKey(request, scope)
  const n = await redis('INCR', key)
  if (n === 1) await redis('EXPIRE', key, String(LOCK_SECONDS))
  return n
}
export const clearFails = (request, scope) => redis('DEL', triesKey(request, scope))

// Revisa la clave del panel (y el bloqueo de intentos). Devuelve una respuesta si hay que cortar, o null.
export async function panelGuard(request) {
  if (!dbConfigured() || !process.env.PEDIDOS_CLAVE) {
    return json({ configured: false, missing: [!dbConfigured() && 'base de datos', !process.env.PEDIDOS_CLAVE && 'PEDIDOS_CLAVE'].filter(Boolean) }, 503)
  }
  if (await isLocked(request, 'panel')) return json({ configured: true, error: 'Demasiados intentos con clave incorrecta. Espera 15 minutos e intenta de nuevo.' }, 429)
  if (!checkKey(request, 'PEDIDOS_CLAVE')) {
    // Sin clave (primera visita) no cuenta como intento fallido
    if (request.headers.get('x-clave')) await registerFail(request, 'panel')
    return json({ configured: true, error: 'Clave incorrecta' }, 401)
  }
  return null
}

export const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })

// Fecha de hoy en Guatemala (el servidor corre en UTC)
export const todayGT = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guatemala' }).format(new Date())
