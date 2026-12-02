// Lógica del listado de pedidos: guardado, lectura de pedidos de WhatsApp y mensajes al cliente

export const BUSINESS = 'World Fragance'
export const STORAGE_KEY = 'wf-pedidos'

export const STATUSES = {
  pendiente: { label: 'Pendiente', short: 'Pendiente' },
  preparando: { label: 'Preparando', short: 'Preparando' },
  listo: { label: 'Listo / En camino', short: 'Listo' },
  entregado: { label: 'Entregado', short: 'Entregado' },
  cancelado: { label: 'Cancelado', short: 'Cancelado' },
}
export const STATUS_FLOW = ['pendiente', 'preparando', 'listo', 'entregado']
export const CHANNELS = { whatsapp: 'WhatsApp', tienda: 'En tienda' }
export const DELIVERIES = { tienda: 'Recoge en tienda', envio: 'Envío a domicilio' }
export const PAYMENTS = ['Efectivo', 'Transferencia / depósito', 'Contra entrega', 'Tarjeta']

export const formatQ = (n) => `Q${Number(n || 0).toLocaleString('es-GT')}`
export const todayISO = () => toISODate(new Date())
export function toISODate(d) {
  const z = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
export function formatDate(iso) {
  if (!iso) return ''
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  const today = todayISO()
  const yest = toISODate(new Date(Date.now() - 864e5))
  const tomorrow = toISODate(new Date(Date.now() + 864e5))
  const day = iso.slice(0, 10)
  if (day === today) return 'Hoy'
  if (day === yest) return 'Ayer'
  if (day === tomorrow) return 'Mañana'
  const sameYear = y === new Date().getFullYear()
  return `${d} ${MONTHS[m - 1]}${sameYear ? '' : ` ${y}`}`
}
export function formatTime(iso) {
  if (!iso || iso.length < 16) return ''
  return new Date(iso).toLocaleTimeString('es-GT', { hour: 'numeric', minute: '2-digit' })
}

// ---------- Guardado (en este navegador) ----------
export function loadOrders() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    return Array.isArray(data) ? data : []
  } catch { return [] }
}
export function saveOrders(orders) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(orders)); return true } catch { return false }
}

export const itemsTotal = (items) => items.reduce((s, i) => s + (typeof i.price === 'number' ? i.price * (i.qty || 1) : 0), 0)
export const orderTotal = (o) => (typeof o.total === 'number' ? o.total : itemsTotal(o.items))
export const itemsCount = (items) => items.reduce((s, i) => s + (Number(i.qty) || 1), 0)

export function emptyOrder(channel = 'whatsapp') {
  return {
    id: null,
    number: null,
    createdAt: null,
    dueDate: todayISO(),
    channel,
    customer: { name: '', phone: '' },
    delivery: channel === 'tienda' ? 'tienda' : 'envio',
    address: '',
    city: '',
    payment: channel === 'tienda' ? 'Efectivo' : 'Transferencia / depósito',
    paid: channel === 'tienda',
    items: [{ name: '', variant: '', qty: 1, price: null }],
    total: null,
    notes: '',
    status: channel === 'tienda' ? 'entregado' : 'pendiente',
    deliveredAt: null,
    history: [],
  }
}

export const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`)

// ---------- Teléfono → enlace de WhatsApp ----------
export function waNumber(phone) {
  let d = String(phone || '').replace(/\D/g, '')
  if (d.length === 8) d = `502${d}` // Guatemala
  return d
}
export function waLink(phone, text) {
  const n = waNumber(phone)
  if (!n) return null
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ''}`
}

const firstName = (name) => (name || '').trim().split(/\s+/)[0] || ''

function itemsText(items) {
  return items.filter((i) => i.name).map((i) => `• ${i.qty > 1 ? `${i.qty}× ` : ''}${i.name}${i.variant ? ` (${i.variant})` : ''}`).join('\n')
}

// Mensajes listos para mandarle al cliente según el estado del pedido
export function customerMessage(order, kind) {
  const hi = `Hola ${firstName(order.customer.name)}`.trim()
  const n = order.number ? ` #${order.number}` : ''
  const total = orderTotal(order)
  const list = itemsText(order.items)
  const pickup = order.delivery === 'tienda'
  switch (kind) {
    case 'confirmar':
      return `${hi} 👋, confirmamos tu pedido${n} en ${BUSINESS}:\n\n${list}\n\n💰 Total: ${formatQ(total)}${pickup ? '' : ' + envío'}\n📅 Entrega: ${formatDate(order.dueDate)}${pickup ? ' (recoges en tienda)' : ''}\n\n¡Gracias por tu compra! ✨`
    case 'listo':
      return pickup
        ? `${hi} ✨, tu pedido${n} ya está listo para recoger en tienda.\n\n${list}\n\n¡Te esperamos! 🛍️`
        : `${hi} 🚚, tu pedido${n} ya va en camino.\n\n${list}\n\nTe avisamos cualquier novedad. ✨`
    case 'entregado':
      return `${hi} 🙌, tu pedido${n} fue entregado. ¡Gracias por comprar en ${BUSINESS}! Esperamos que disfrutes tus fragancias. ✨`
    default:
      return `${hi} 👋, te escribimos de ${BUSINESS} sobre tu pedido${n}.`
  }
}

// ---------- Leer el pedido que llega por WhatsApp desde el catálogo ----------
const parseQ = (s) => {
  const m = String(s).replace(/[*_]/g, '').match(/Q\s*([\d.,]+)/i)
  if (!m) return null
  // es-GT usa coma para miles: "Q1,250" → 1250
  const n = Number(m[1].replace(/,/g, ''))
  return Number.isFinite(n) ? n : null
}

export function parseWhatsAppOrder(raw) {
  const order = emptyOrder('whatsapp')
  order.items = []
  const lines = String(raw || '')
    .split(/\r?\n/)
    // Quita prefijos de chat exportado/copiado: "[2/12/26, 10:30] Ana: " o "2/12/26 10:30 - Ana: "
    .map((l) => l.replace(/^\s*\[?\d{1,2}\/\d{1,2}\/\d{2,4},? [^\]-]*[\]-]\s*[^:]{1,40}:\s*/, ''))

  let section = ''
  let current = null
  const notes = []
  let found = false

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) continue
    const plain = line.replace(/[*_~]/g, '')
    if (/^(¡?gracias|hola, quiero)/i.test(plain)) continue

    if (/productos/i.test(plain) && plain.length < 25) { section = 'productos'; continue }
    if (/^\W*resumen/i.test(plain)) { section = 'resumen'; continue }
    if (/^\W*(mis datos|tus datos)/i.test(plain)) { section = 'datos'; continue }
    if (/^\W*entrega\s*$/i.test(plain)) { section = 'entrega'; continue }
    if (/^\W*pago\s*$/i.test(plain)) { section = 'pago'; continue }
    if (/^\W*notas\s*$/i.test(plain)) { section = 'notas'; continue }

    const kv = plain.match(/^-\s*([^:]+):\s*(.*)$/)

    if (section === 'productos') {
      const item = plain.match(/^(\d+)[.)]\s+(.+)$/)
      if (item) {
        const name = item[2].replace(/\s*\([^)]*\)\s*$/, '').trim()
        current = { name, variant: '', qty: 1, price: null }
        order.items.push(current)
        found = true
        continue
      }
      if (kv && current) {
        const key = kv[1].toLowerCase()
        if (key.includes('presentaci')) current.variant = kv[2].trim()
        else if (key.includes('cantidad')) current.qty = Math.max(1, parseInt(kv[2], 10) || 1)
        else if (key.includes('precio')) {
          const total = parseQ(kv[2])
          // En el mensaje el precio es el total de la línea: se guarda por unidad
          current.price = total === null ? null : Math.round(total / current.qty)
        }
      }
      continue
    }
    if (section === 'resumen' && kv && /total/i.test(kv[1])) {
      const t = parseQ(kv[2])
      if (t !== null) order.total = t
      continue
    }
    if (kv) {
      const key = kv[1].toLowerCase()
      const val = kv[2].trim()
      if (key === 'nombre') { order.customer.name = val; found = true }
      else if (key.startsWith('tel')) { order.customer.phone = val; found = true }
      else if (key === 'tipo') order.delivery = /tienda/i.test(val) ? 'tienda' : 'envio'
      else if (key.startsWith('direcci')) order.address = val
      else if (key.startsWith('municipio')) order.city = val
      else if (key.startsWith('método') || key.startsWith('metodo')) {
        order.payment = /contra/i.test(val) ? 'Contra entrega' : /efectivo/i.test(val) ? 'Efectivo' : /transfer|dep/i.test(val) ? 'Transferencia / depósito' : val
      } else if (section === 'notas') notes.push(plain.replace(/^-\s*/, ''))
      continue
    }
    if (section === 'notas') notes.push(plain.replace(/^-\s*/, ''))
  }

  if (!found) return null
  order.paid = false
  order.notes = notes.join('\n')
  if (!order.items.length) order.items = [{ name: '', variant: '', qty: 1, price: null }]
  // Si el total incluía "+ por cotizar" o envío, se respeta el total del mensaje; si no venía, se calcula
  return order
}

// ---------- Exportar ----------
export function toCSV(orders) {
  const head = ['#', 'Fecha pedido', 'Fecha entrega', 'Canal', 'Cliente', 'Teléfono', 'Productos', 'Total', 'Pago', 'Pagado', 'Entrega', 'Dirección', 'Estado', 'Entregado el', 'Notas']
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const rows = orders.map((o) => [
    o.number, o.createdAt?.slice(0, 10), o.dueDate, CHANNELS[o.channel], o.customer.name, o.customer.phone,
    o.items.filter((i) => i.name).map((i) => `${i.qty}x ${i.name}${i.variant ? ` (${i.variant})` : ''}`).join(' | '),
    orderTotal(o), o.payment, o.paid ? 'Sí' : 'No', DELIVERIES[o.delivery], [o.address, o.city].filter(Boolean).join(', '),
    STATUSES[o.status]?.label, o.deliveredAt ? o.deliveredAt.slice(0, 16).replace('T', ' ') : '', o.notes,
  ])
  return '﻿' + [head, ...rows].map((r) => r.map(esc).join(',')).join('\n')
}

export function download(filename, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
