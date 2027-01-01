// Lógica del listado de pedidos: guardado, lectura de pedidos de WhatsApp y mensajes al cliente

import { TIENDA } from '../data/tienda.js'
import { refDeTexto } from '../lib/referido.js'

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
export const CHANNELS = { web: 'Página web', whatsapp: 'WhatsApp', agente: 'Agente IA', tienda: 'En tienda', otro: 'Redes / llamada' }
export const DELIVERIES = { tienda: 'Recoge en tienda', envio: 'Envío a domicilio' }
export const PAYMENTS = ['Efectivo', 'Transferencia / depósito', 'Contra entrega', 'Tarjeta']

export const formatQ = (n) => `Q${Number(n || 0).toLocaleString('es-GT')}`
export const todayISO = () => toISODate(new Date())
export function toISODate(d) {
  const z = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`
}
// Día de Guatemala (del equipo) de una fecha con hora: los pedidos se guardan en hora universal, 6 horas adelante
export const dayOf = (iso) => (iso ? toISODate(new Date(iso)) : '')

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
    ref: '', // código de quien lo recomendó: REV-001 (revendedora) o ANA25 (cliente)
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
        ? `${hi} ✨, tu pedido${n} ya está listo para recoger en tienda.\n\n${list}\n\n📍 ${TIENDA.direccion}\n🕘 ${TIENDA.horario.join(' · ')}\n\n¡Te esperamos! 🛍️`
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
  order.ref = refDeTexto(raw)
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

// ---------- Leer un mensaje escrito a mano (no viene del catálogo) ----------
const normText = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9\n]+/g, ' ')
const NUM_WORDS = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10 }
// Palabras que indican la presentación → texto con el que empieza la opción en el catálogo
const VARIANT_HINTS = [
  [/\b(decants?|10 ?ml|muestras?)\b/, 'DECANTS'],
  [/\b60( ?ml)?\b/, '60 ML'],
  [/\b100( ?ml)?\b/, '100 ML'],
  [/\b(original(es)?|completa|sellad[oa]s?|caja)\b/, 'Botella Completa'],
  [/\b(rellenos?|refill|recarga)\b/, 'Relleno'],
]
const CHAT_PREFIX = /^\s*\[?\d{1,2}\/\d{1,2}\/\d{2,4},? [^\]-]*[\]-]\s*([^:]{1,40}):\s*/
const PHONE_RE = /(?:\+?502[\s-]?)?\b\d{4}[\s-]?\d{4}\b/

function pickOption(product, segment) {
  for (const [re, start] of VARIANT_HINTS) {
    if (re.test(segment)) {
      const op = product.options.find((o) => o.size.toUpperCase().startsWith(start.toUpperCase()))
      if (op) return { op, guessed: false }
    }
  }
  return { op: product.options.find((o) => typeof o.price === 'number') || product.options[0], guessed: true }
}

function pickQty(before, after) {
  const clean = (t) => t.replace(/\b\d+ ?ml\b/g, ' ').replace(/\b(60|100)\b/g, ' ')
  const b = clean(before).trim()
  const a = clean(after).trim()
  const m = b.match(/(?:^|\s)(\d{1,2}|un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)(?:\s*x)?(?:\s+(?:decants?|botellas?|perfumes?|frascos?|muestras?|originales?|rellenos?|de|del|el|la|los|las))*\s*$/)
    || a.match(/^\s*(?:x\s*(\d{1,2})|(\d{1,2})\s*(?:x|unidades?|pzs?)\b)/)
  if (!m) return 1
  const raw = m[1] || m[2]
  const n = NUM_WORDS[raw] ?? parseInt(raw, 10)
  return n >= 1 && n <= 50 ? n : 1
}

// Busca en el mensaje los perfumes del catálogo, cuántos y qué presentación; el cliente y su teléfono
export function parseFreeText(raw, productos) {
  const order = emptyOrder('whatsapp')
  order.items = []
  order.sourceText = String(raw || '').trim()
  order.ref = refDeTexto(raw)
  let guessedAny = false

  const lines = order.sourceText.split(/\r?\n/)
  const body = []
  for (const line of lines) {
    const m = line.match(CHAT_PREFIX)
    if (m) {
      const sender = m[1].trim()
      if (PHONE_RE.test(sender)) { if (!order.customer.phone) order.customer.phone = sender }
      else if (!order.customer.name) order.customer.name = sender
      body.push(line.slice(m[0].length))
    } else body.push(line)
  }
  const text = body.join('\n')

  if (!order.customer.phone) {
    const ph = text.match(PHONE_RE)
    if (ph) order.customer.phone = ph[0].trim()
  }
  const nameLine = text.match(/(?:[Mm]e llamo|[Mm]i nombre es|[Ss]oy|[Nn]ombre:?)\s+([A-ZÁÉÍÓÚÑ][\wáéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑ][\wáéíóúñ]+)?)/)
  if (nameLine && !order.customer.name) order.customer.name = nameLine[1]
  const addr = text.match(/direcci[oó]n\s*(?:es)?\s*:?\s*(.+)/i)
  if (addr) order.address = addr[1].split(/[,.;]?\s*(?:mi\s+)?(?:n[uú]mero|tel[eé]fono|cel(?:ular)?|whats?app|me llamo|soy)\b/i)[0].replace(PHONE_RE, '').replace(/[\s,.;]+$/, '').trim()

  const t = normText(text)
  if (/\b(recog\w*|paso por|pasar por|en tienda|voy a la tienda|lo busco)\b/.test(t)) order.delivery = 'tienda'
  if (/\b(envio|enviar|envian|mandar|mandan|domicilio|direccion|a mi casa)\b/.test(t)) order.delivery = 'envio'
  if (/\bcontra ?entrega\b/.test(t)) order.payment = 'Contra entrega'
  else if (/\b(transferencia|deposito|transferi|deposite)\b/.test(t)) order.payment = 'Transferencia / depósito'
  else if (/\befectivo\b/.test(t)) order.payment = 'Efectivo'
  else if (/\btarjeta\b/.test(t)) order.payment = 'Tarjeta'

  // Nombres del catálogo, los más largos primero ("9 PM Rebel" antes que "9 PM")
  const names = productos
    .map((p) => ({ p, key: normText(p.name).trim() }))
    .filter((x) => x.key.replace(/\s/g, '').length >= 3)
    .sort((a, b) => b.key.length - a.key.length)

  for (const lineText of t.split('\n')) {
    let work = ` ${lineText.replace(/\s+/g, ' ').trim()} `
    const hits = []
    for (const { p, key } of names) {
      let idx = work.indexOf(` ${key} `)
      while (idx !== -1) {
        hits.push({ p, start: idx + 1, end: idx + 1 + key.length })
        work = work.slice(0, idx + 1) + '#'.repeat(key.length) + work.slice(idx + 1 + key.length)
        idx = work.indexOf(` ${key} `)
      }
    }
    hits.sort((a, b) => a.start - b.start)
    const plain = work
    hits.forEach((h, i) => {
      const prevEnd = i ? hits[i - 1].end : 0
      const nextStart = i < hits.length - 1 ? hits[i + 1].start : plain.length
      // Cada perfume solo mira su parte de la frase: hasta la "y", coma o "también" más cercana
      const SEP = / (?:y|e|mas|tambien|ademas|aparte|otro|otra) /
      const beforeAll = plain.slice(prevEnd, h.start).replace(/#+/g, ' ')
      const before = beforeAll.split(SEP).pop()
      const after = plain.slice(h.end, nextStart).replace(/#+/g, ' ').split(SEP)[0]
      const { op, guessed } = pickOption(h.p, `${before} ${after}`)
      if (guessed) guessedAny = true
      order.items.push({ name: h.p.name, variant: op?.size || '', qty: pickQty(before, after), price: typeof op?.price === 'number' ? op.price : null })
    })
  }

  order.parseNote = order.items.length
    ? `Encontré ${order.items.length} perfume${order.items.length > 1 ? 's' : ''} en el mensaje.${guessedAny ? ' Donde no decía la presentación puse la primera: revísala.' : ''} Revisa que todo esté bien antes de guardar.`
    : 'No encontré perfumes del catálogo en el mensaje. Escríbelos abajo; el mensaje original queda guardado al final.'
  if (!order.items.length) order.items = [{ name: '', variant: '', qty: 1, price: null }]
  return order
}

// ---------- Exportar ----------
export function toCSV(orders) {
  const head = ['#', 'Fecha pedido', 'Fecha entrega', 'Canal', 'Recomendó', 'Cliente', 'Teléfono', 'Productos', 'Total', 'Pago', 'Pagado', 'Entrega', 'Dirección', 'Estado', 'Entregado el', 'Notas']
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const rows = orders.map((o) => [
    o.number, dayOf(o.createdAt), o.dueDate, CHANNELS[o.channel], o.ref || '', o.customer.name, o.customer.phone,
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
