// Público: registra en el panel el pedido que el cliente arma en el catálogo, aunque no llegue a enviar el WhatsApp.
//  POST { codigo, cliente, telefono, entrega, direccion, municipio, pago, notas, ref, productos: [{ id, presentacion, cantidad }] }
// Los precios y descuentos se calculan aquí con el catálogo: lo que diga el navegador no cuenta.
import { dbConfigured, json, ORDERS_KEY, redis, saveOrder, todayGT } from './_db.js'
import { allProducts } from './_catalogo.js'
import { orderPushPayload, pushToAll } from './_push.js'
import { CARGO_CONTRA_ENTREGA, computeTotals, formatQ, isQuote } from '../src/lib/catalog.js'
import { emptyOrder, newId } from '../src/pedidos/orders.js'
import { normalizarRef } from '../src/lib/referido.js'

const PAGOS = { transferencia: 'Transferencia / depósito', contraentrega: 'Contra entrega', efectivo: 'Efectivo' }
const MAX_POR_CONEXION = 8 // cada 10 minutos
const MAX_POR_HORA = 60 // entre todos: freno contra pedidos falsos en masa
const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max)

async function overLimit(key, max, seconds) {
  const n = await redis('INCR', key)
  if (n === 1) await redis('EXPIRE', key, String(seconds))
  return n > max
}
const addDays = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10)

export async function POST(request) {
  if (!dbConfigured()) return json({ ok: false }, 503)
  const raw = await request.text()
  if (raw.length > 20000) return json({ ok: false, error: 'Pedido demasiado grande' }, 413)
  let b = null
  try { b = JSON.parse(raw) } catch { /* se rechaza abajo */ }
  const bad = (error) => json({ ok: false, error }, 400)
  if (!b || typeof b !== 'object') return bad('Pedido inválido')

  const codigo = /^[A-HJ-NP-Z2-9]{8}$/.test(b.codigo) ? b.codigo : null
  const customer = { name: text(b.cliente, 80), phone: text(b.telefono, 25) }
  const digits = customer.phone.replace(/\D/g, '').length
  if (!codigo || customer.name.length < 2 || digits < 8 || digits > 15) return bad('Faltan datos')
  if (!Array.isArray(b.productos) || !b.productos.length || b.productos.length > 40) return bad('Faltan productos')

  const ip = (request.headers.get('x-forwarded-for') || 'desconocida').split(',')[0].trim()
  if (await overLimit(`wf:web:ip:${ip}`, MAX_POR_CONEXION, 600)) return json({ ok: false, error: 'Demasiados pedidos seguidos' }, 429)

  const byId = new Map((await allProducts()).map((p) => [p.id, p]))
  const cart = []
  for (const i of b.productos) {
    const p = byId.get(i?.id)
    const option = p?.options.find((o) => o.size === i.presentacion)
    if (!option || !Number.isInteger(i.cantidad) || i.cantidad < 1 || i.cantidad > 99) return bad('Producto inválido')
    cart.push({ name: p.name, variant: option.size, price: option.price, quantity: i.cantidad })
  }

  // En tienda: transferencia (se aparta) o efectivo al llegar; a domicilio: transferencia o contra entrega
  const envio = b.entrega !== 'tienda'
  const pago = b.pago === (envio ? 'contraentrega' : 'efectivo') ? b.pago : 'transferencia'
  const totals = computeTotals(cart)
  const fee = pago === 'contraentrega' ? Math.round(totals.total * CARGO_CONTRA_ENTREGA / 100) : 0
  const notes = [
    text(b.notas, 500),
    ...totals.applied.map((a) => `${a.title}${a.times > 1 ? ` x${a.times}` : ''}: -${formatQ(a.saving)}`),
    fee && `Logística contra entrega (${CARGO_CONTRA_ENTREGA}%): +${formatQ(fee)}`,
    totals.hasQuote && 'Lleva productos por cotizar',
    !envio && (pago === 'transferencia' ? 'Transferencia para apartar: al confirmar el pago, guardar el producto' : 'Paga al recoger: el producto no está apartado'),
    pago === 'transferencia' && 'Revisar en WhatsApp el comprobante de la transferencia',
  ].filter(Boolean)
  const now = new Date().toISOString()
  const order = {
    ...emptyOrder('web'),
    customer,
    ref: normalizarRef(b.ref),
    delivery: envio ? 'envio' : 'tienda',
    address: envio ? text(b.direccion, 200) : '',
    city: envio ? text(b.municipio, 100) : '',
    payment: PAGOS[pago],
    items: cart.map((i) => ({ name: i.name, variant: i.variant, qty: i.quantity, price: isQuote(i.price) ? null : i.price })),
    total: totals.total + fee,
    logistica: fee,
    notes: notes.join('\n'),
    dueDate: envio ? addDays(todayGT(), 3) : todayGT(),
    webCode: codigo,
    webAt: now,
    updatedAt: now,
  }

  // Si el mismo cliente corrige su carrito y lo vuelve a enviar, se actualiza su pedido en vez de duplicarlo
  const codeKey = `wf:web:codigo:${codigo}`
  const id = newId()
  if (!(await redis('SET', codeKey, id, 'NX', 'EX', '86400'))) {
    const prevRaw = await redis('HGET', ORDERS_KEY, await redis('GET', codeKey))
    const prev = prevRaw && JSON.parse(prevRaw)
    if (!prev) return json({ ok: false }, 409)
    // Ya lo tocaron en el panel: no se pisa
    if (prev.status !== 'pendiente' || prev.updatedAt !== prev.webAt) return json({ ok: true, numero: prev.number, actualizado: false })
    await saveOrder({ ...prev, ...order, id: prev.id, number: prev.number, createdAt: prev.createdAt, history: prev.history })
    return json({ ok: true, numero: prev.number, actualizado: true })
  }
  if (await overLimit('wf:web:hora', MAX_POR_HORA, 3600)) { await redis('DEL', codeKey); return json({ ok: false }, 429) }
  try {
    const saved = await saveOrder({ ...order, id, createdAt: now, history: [{ status: 'pendiente', at: now, by: 'web' }] })
    await pushToAll(orderPushPayload(saved)).catch(() => {})
    return json({ ok: true, numero: saved.number }, 201)
  } catch (err) {
    await redis('DEL', codeKey).catch(() => {})
    throw err
  }
}
