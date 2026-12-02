// Panel de pedidos: leer, guardar y borrar (protegido con PEDIDOS_CLAVE)
import { allOrders, checkKey, clearFails, dbConfigured, deleteOrder, isLocked, json, registerFail, saveOrder } from './_db.js'

const LOCKED = { configured: true, error: 'Demasiados intentos con clave incorrecta. Espera 15 minutos e intenta de nuevo.' }

async function guard(request) {
  if (!dbConfigured() || !process.env.PEDIDOS_CLAVE) {
    return json({ configured: false, missing: [!dbConfigured() && 'base de datos', !process.env.PEDIDOS_CLAVE && 'PEDIDOS_CLAVE'].filter(Boolean) }, 503)
  }
  if (await isLocked(request, 'panel')) return json(LOCKED, 429)
  if (!checkKey(request, 'PEDIDOS_CLAVE')) {
    // Sin clave (primera visita) no cuenta como intento fallido
    if (request.headers.get('x-clave')) await registerFail(request, 'panel')
    return json({ configured: true, error: 'Clave incorrecta' }, 401)
  }
  return null
}

const isOrder = (o) => o && typeof o.id === 'string' && o.customer && Array.isArray(o.items)

export async function GET(request) {
  const blocked = await guard(request)
  if (blocked) return blocked
  if (new URL(request.url).searchParams.has('login')) await clearFails(request, 'panel')
  return json({ configured: true, orders: await allOrders() })
}

// Crea o actualiza un pedido (o varios: { orders: [...] } para subir los de un equipo)
export async function PUT(request) {
  const blocked = await guard(request)
  if (blocked) return blocked
  const body = await request.json().catch(() => null)
  const list = Array.isArray(body?.orders) ? body.orders : [body]
  if (!list.every(isOrder)) return json({ error: 'Pedido inválido' }, 400)
  const saved = []
  for (const o of list) saved.push(await saveOrder({ ...o, createdAt: o.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() }))
  return json({ orders: saved })
}

export async function DELETE(request) {
  const blocked = await guard(request)
  if (blocked) return blocked
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return json({ error: 'Falta id' }, 400)
  await deleteOrder(id)
  return json({ ok: true })
}
