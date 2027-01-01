// Entrada de pedidos desde fuera (agente de IA, n8n, Make, WhatsApp Cloud API…), protegida con AGENTE_CLAVE.
// POST /api/agente  con header  x-clave: <AGENTE_CLAVE>
// Acepta el pedido ya ordenado:
//   { "cliente": "Ana", "telefono": "5555 1234", "productos": [{ "nombre": "Khamrah", "presentacion": "DECANTS 10ML", "cantidad": 2, "precio": 35 }],
//     "entrega": "envio" | "tienda", "direccion": "...", "municipio": "...", "pago": "Transferencia", "total": 70, "notas": "..." }
// o el texto de la conversación / resumen:  { "texto": "quiero 2 decants de khamrah…", "telefono": "5555 1234" }
import { checkKey, dbConfigured, isLocked, json, registerFail, saveOrder, todayGT } from './_db.js'
import { emptyOrder, newId, parseFreeText, parseWhatsAppOrder } from '../src/pedidos/orders.js'
import { normalizarRef, refDeTexto } from '../src/lib/referido.js'
import { allProducts } from './_catalogo.js'
import { orderPushPayload, pushToAll } from './_push.js'

const str = (v) => (v === undefined || v === null ? '' : String(v).trim())
const num = (v) => {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(/[^\d.]/g, ''))
  return Number.isFinite(n) && String(v ?? '').trim() !== '' ? n : null
}

function fromStructured(b, productos) {
  const byName = new Map(productos.map((p) => [p.name.toLowerCase(), p]))
  const o = emptyOrder('agente')
  o.customer = { name: str(b.cliente || b.nombre || b.name), phone: str(b.telefono || b.phone || b.whatsapp) }
  o.items = (Array.isArray(b.productos || b.items) ? (b.productos || b.items) : []).map((i) => {
    const name = str(i.nombre || i.name || i.producto)
    const variant = str(i.presentacion || i.variant || i.tamano)
    const p = byName.get(name.toLowerCase())
    const op = p?.options.find((x) => x.size.toLowerCase() === variant.toLowerCase())
      || p?.options.find((x) => variant && x.size.toLowerCase().includes(variant.toLowerCase()))
    const price = num(i.precio ?? i.price) ?? (typeof op?.price === 'number' ? op.price : null)
    return { name: p?.name || name, variant: op?.size || variant, qty: Math.max(1, parseInt(i.cantidad ?? i.qty ?? 1, 10) || 1), price }
  }).filter((i) => i.name)
  return o
}

export async function POST(request) {
  if (!dbConfigured() || !process.env.AGENTE_CLAVE) return json({ ok: false, error: 'El sistema de pedidos aún no está configurado' }, 503)
  if (await isLocked(request, 'agente')) return json({ ok: false, error: 'Demasiados intentos con clave incorrecta. Espera 15 minutos.' }, 429)
  if (!checkKey(request, 'AGENTE_CLAVE')) { await registerFail(request, 'agente'); return json({ ok: false, error: 'Clave incorrecta' }, 401) }

  const b = await request.json().catch(() => null)
  if (!b || typeof b !== 'object') return json({ ok: false, error: 'Envía el pedido en JSON' }, 400)

  const productos = await allProducts()
  const texto = str(b.texto || b.text || b.mensaje)
  let o = Array.isArray(b.productos || b.items) ? fromStructured(b, productos) : null
  if (!o && texto) o = parseWhatsAppOrder(texto) || parseFreeText(texto, productos)
  if (!o) return json({ ok: false, error: 'Incluye "productos" o "texto"' }, 400)

  // Lo que venga explícito manda sobre lo leído del texto
  if (str(b.cliente || b.nombre)) o.customer.name = str(b.cliente || b.nombre)
  o.ref = normalizarRef(b.ref) || refDeTexto(texto)
  if (str(b.telefono || b.phone)) o.customer.phone = str(b.telefono || b.phone)
  if (str(b.entrega)) o.delivery = /tienda|recog/i.test(b.entrega) ? 'tienda' : 'envio'
  if (str(b.direccion)) o.address = str(b.direccion)
  if (str(b.municipio || b.ciudad)) o.city = str(b.municipio || b.ciudad)
  if (str(b.pago)) o.payment = /contra/i.test(b.pago) ? 'Contra entrega' : /efectivo/i.test(b.pago) ? 'Efectivo' : /tarjeta/i.test(b.pago) ? 'Tarjeta' : /transf|dep/i.test(b.pago) ? 'Transferencia / depósito' : str(b.pago)
  if (num(b.total) !== null) o.total = num(b.total)
  if (str(b.fecha_entrega)) o.dueDate = str(b.fecha_entrega).slice(0, 10)
  const notes = [str(b.notas || b.notes), o.notes].filter(Boolean)

  const now = new Date().toISOString()
  const order = {
    ...o,
    id: newId(),
    channel: 'agente',
    status: 'pendiente',
    paid: Boolean(b.pagado),
    paidAt: b.pagado ? now : null,
    dueDate: o.dueDate && o.dueDate >= todayGT() ? o.dueDate : todayGT(),
    notes: [...new Set(notes)].join('\n'),
    sourceText: texto || undefined,
    parseNote: undefined,
    createdAt: now,
    updatedAt: now,
    history: [{ status: 'pendiente', at: now, by: 'agente' }],
  }
  if (!order.items.length) order.items = [{ name: '', variant: '', qty: 1, price: null }]
  if (typeof order.total !== 'number') order.total = null

  const saved = await saveOrder(order)
  await pushToAll(orderPushPayload(saved)).catch(() => {})
  return json({ ok: true, numero: saved.number, id: saved.id, mensaje: `Pedido #${saved.number} registrado` }, 201)
}
