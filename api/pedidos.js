// Panel de pedidos: leer, guardar y borrar (protegido con PEDIDOS_CLAVE)
import { allOrders, clearFails, deleteOrder, json, ORDERS_KEY, panelGuard as guard, redis, saveOrder } from './_db.js'
import { giveBack, syncStock } from './_inventario.js'
import { deliveredPushPayload, orderPushPayload, pushToAll } from './_push.js'

// Cuándo se pagó: decide en qué corte entra la comisión. Lo pone el servidor para que un equipo con datos viejos no lo borre.
function fechaDePago(prev, o) {
  if (!o.paid) return null
  if (prev?.paid) return prev.paidAt || prev.deliveredAt || prev.createdAt
  return prev ? new Date().toISOString() : o.paidAt || o.deliveredAt || o.createdAt || new Date().toISOString()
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
  const created = []
  const delivered = []
  for (const o of list) {
    const prevRaw = await redis('HGET', ORDERS_KEY, o.id)
    let prev = null
    try { prev = prevRaw ? JSON.parse(prevRaw) : null } catch { /* registro dañado */ }
    const synced = await syncStock(prev, o)
    const s = await saveOrder({ ...synced, paidAt: fechaDePago(prev, o), createdAt: o.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() })
    saved.push(s)
    if (!prevRaw) created.push(s)
    else if (s.status === 'entregado' && prev?.status !== 'entregado') delivered.push(s)
  }
  // Avisos push a los demás dispositivos (no al que hizo el cambio). Al subir muchos pedidos de golpe no se avisa.
  const except = request.headers.get('x-push-endpoint') || undefined
  const toSend = [...created.map(orderPushPayload), ...delivered.map(deliveredPushPayload)]
  if (toSend.length && toSend.length <= 3) {
    await Promise.all(toSend.map((payload) => pushToAll(payload, { except }).catch(() => {})))
  }
  return json({ orders: saved })
}

export async function DELETE(request) {
  const blocked = await guard(request)
  if (blocked) return blocked
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return json({ error: 'Falta id' }, 400)
  // Si estaba apartado y no se entregó, sus unidades vuelven al inventario
  const raw = await redis('HGET', ORDERS_KEY, id)
  try {
    const o = raw && JSON.parse(raw)
    if (o && o.status !== 'entregado') await giveBack(o)
  } catch { /* registro dañado */ }
  await deleteOrder(id)
  return json({ ok: true })
}
