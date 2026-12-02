// Panel de pedidos: leer, guardar y borrar (protegido con PEDIDOS_CLAVE)
import { allOrders, clearFails, deleteOrder, json, ORDERS_KEY, panelGuard as guard, redis, saveOrder } from './_db.js'
import { orderPushPayload, pushToAll } from './_push.js'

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
  const created = []
  for (const o of list) {
    const isNew = !(await redis('HEXISTS', ORDERS_KEY, o.id))
    const s = await saveOrder({ ...o, createdAt: o.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() })
    saved.push(s)
    if (isNew) created.push(s)
  }
  // Aviso push a los demás dispositivos (no al que lo creó). Al subir muchos pedidos de golpe no se avisa.
  if (created.length && created.length <= 3) {
    const except = request.headers.get('x-push-endpoint') || undefined
    await Promise.all(created.map((o) => pushToAll(orderPushPayload(o), { except }).catch(() => {})))
  }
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
