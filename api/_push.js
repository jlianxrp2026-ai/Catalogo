// Notificaciones push (llegan al teléfono y a la PC aunque la app esté cerrada).
// Las llaves VAPID se crean solas la primera vez y se guardan en la base de datos.
import { createHash } from 'node:crypto'
import webpush from 'web-push'
import { redis } from './_db.js'

const VAPID_KEY = 'wf:push:vapid'
const SUBS_KEY = 'wf:push:subs'

export async function getVapid() {
  let saved = await redis('GET', VAPID_KEY)
  if (!saved) {
    const keys = webpush.generateVAPIDKeys()
    // NX: si otro equipo las creó al mismo tiempo, se queda con las primeras
    await redis('SET', VAPID_KEY, JSON.stringify(keys), 'NX')
    saved = await redis('GET', VAPID_KEY)
  }
  return JSON.parse(saved)
}

const subId = (endpoint) => createHash('sha256').update(String(endpoint)).digest('hex').slice(0, 32)

export async function saveSubscription(subscription, device) {
  if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) throw new Error('Suscripción inválida')
  const record = { subscription, device: String(device || '').slice(0, 80), savedAt: new Date().toISOString() }
  await redis('HSET', SUBS_KEY, subId(subscription.endpoint), JSON.stringify(record))
}

export const removeSubscription = (endpoint) => redis('HDEL', SUBS_KEY, subId(endpoint))

async function listSubscriptions() {
  const flat = (await redis('HGETALL', SUBS_KEY)) || []
  const out = []
  for (let i = 1; i < flat.length; i += 2) {
    try { out.push(JSON.parse(flat[i])) } catch { /* registro dañado */ }
  }
  return out
}

const subject = () => `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || 'vercel.app'}`

// Manda el aviso a todos los dispositivos (menos el que hizo el cambio, si se indica)
export async function pushToAll(payload, { except, only } = {}) {
  let subs
  try { subs = await listSubscriptions() } catch { return { sent: 0 } }
  if (only) subs = subs.filter((s) => s.subscription.endpoint === only)
  else if (except) subs = subs.filter((s) => s.subscription.endpoint !== except)
  if (!subs.length) return { sent: 0 }
  const { publicKey, privateKey } = await getVapid()
  const body = JSON.stringify({ url: '/pedidos/', ...payload })
  let sent = 0
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification(s.subscription, body, {
        TTL: 6 * 3600,
        urgency: 'high',
        vapidDetails: { subject: subject(), publicKey, privateKey },
      })
      sent++
    } catch (err) {
      // El dispositivo ya no acepta avisos (se desinstaló o se borraron los permisos)
      if (err?.statusCode === 404 || err?.statusCode === 410) await removeSubscription(s.subscription.endpoint).catch(() => {})
    }
  }))
  return { sent }
}

export function orderPushPayload(o) {
  const items = (o.items || []).filter((i) => i.name).map((i) => `${i.qty}× ${i.name}`).join(', ') || 'sin productos'
  const total = typeof o.total === 'number' ? o.total : (o.items || []).reduce((s, i) => s + (typeof i.price === 'number' ? i.price * (i.qty || 1) : 0), 0)
  return {
    title: `🛍️ Nuevo pedido #${o.number}${o.channel === 'agente' ? ' · Agente IA' : o.channel === 'web' ? ' · Página web' : ''}`,
    body: `${o.customer?.name || 'Cliente'} — ${items} — Q${total.toLocaleString('es-GT')}`,
    tag: `pedido-${o.id}`,
  }
}

export function deliveredPushPayload(o) {
  const items = (o.items || []).filter((i) => i.name).map((i) => `${i.qty}× ${i.name}`).join(', ')
  return {
    title: `✅ Pedido #${o.number} entregado`,
    body: `${o.customer?.name || 'Cliente'}${items ? ` — ${items}` : ''}${o.paid ? ' — pagado' : ' — ⚠️ sin pagar'}`,
    tag: `entregado-${o.id}`,
  }
}
