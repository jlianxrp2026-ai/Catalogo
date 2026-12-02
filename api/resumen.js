// Resumen diario de pedidos por entregar, por aviso push. Lo llama la tarea programada de Vercel (vercel.json → crons).
// Si alguien más llama esta dirección, no pasa nada: solo se envía una vez cada 6 horas.
import { allOrders, dbConfigured, json, redis, todayGT } from './_db.js'
import { pushToAll } from './_push.js'

const ACTIVE = ['pendiente', 'preparando', 'listo']

export async function GET(request) {
  const secret = process.env.CRON_SECRET
  if (secret && request.headers.get('authorization') !== `Bearer ${secret}`) return json({ ok: false }, 401)
  if (!dbConfigured()) return json({ ok: false, error: 'Sin base de datos' }, 503)
  const first = await redis('SET', 'wf:push:resumen', String(Date.now()), 'NX', 'EX', String(6 * 3600))
  if (first !== 'OK') return json({ ok: true, skipped: 'ya enviado' })

  const today = todayGT()
  const active = (await allOrders()).filter((o) => ACTIVE.includes(o.status))
  if (!active.length) return json({ ok: true, pending: 0 })
  const late = active.filter((o) => o.dueDate && o.dueDate < today).length
  const forToday = active.filter((o) => o.dueDate === today).length
  const { sent } = await pushToAll({
    title: `☀️ Buenos días: ${active.length} pedido${active.length > 1 ? 's' : ''} por entregar`,
    body: [forToday ? `${forToday} para hoy` : null, late ? `⚠️ ${late} atrasado${late > 1 ? 's' : ''}` : null].filter(Boolean).join(' · ') || 'Revisa tu lista de pedidos',
    tag: 'resumen-diario',
  })
  return json({ ok: true, pending: active.length, sent })
}
