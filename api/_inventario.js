// Inventario: cuántas unidades hay de cada perfume y presentación (hash de Redis "nombre|presentación" → cantidad).
import { createRequire } from 'node:module'
import { redis } from './_db.js'

const require = createRequire(import.meta.url)
const productos = require('../src/productos.json')
const VALID = new Set(productos.flatMap((p) => p.options.map((o) => `${p.name}|${o.size}`)))

export const STOCK_KEY = 'wf:inventario'
export const fieldOf = (name, size) => `${String(name || '').trim()}|${String(size || '').trim()}`
export const isValidField = (field) => VALID.has(field)

export async function allStock() {
  const flat = (await redis('HGETALL', STOCK_KEY)) || []
  const out = []
  for (let i = 0; i < flat.length; i += 2) {
    const cut = flat[i].lastIndexOf('|')
    out.push({ name: flat[i].slice(0, cut), size: flat[i].slice(cut + 1), qty: Math.max(0, Number(flat[i + 1]) || 0) })
  }
  return out
}

export async function setQty(field, qty) {
  await redis('HSET', STOCK_KEY, field, String(qty))
  return qty
}
export async function addQty(field, delta) {
  const n = Number(await redis('HINCRBY', STOCK_KEY, field, String(delta)))
  return n < 0 ? setQty(field, 0) : n
}

// ---- Pedidos ↔ inventario ----
// Un pedido aparta sus unidades desde "preparando" y las devuelve si vuelve a pendiente o se cancela.
// Lo apartado se anota en order.stockTaken para devolver exactamente eso.
const HOLDS = ['preparando', 'listo', 'entregado']
const DAY = 24 * 60 * 60 * 1000
const itemsKey = (o) => JSON.stringify(o.items.map((i) => [i.name, i.variant, Number(i.qty) || 1]))

async function take(order) {
  const taken = []
  for (const i of order.items) {
    const field = fieldOf(i.name, i.variant)
    const current = await redis('HGET', STOCK_KEY, field)
    if (current === null) continue // esa presentación no se lleva en inventario
    const n = Math.min(Math.max(1, Number(i.qty) || 1), Math.max(0, Number(current) || 0))
    if (!n) continue
    await redis('HINCRBY', STOCK_KEY, field, String(-n))
    taken.push({ field, n })
  }
  return taken
}

export async function giveBack(order) {
  for (const { field, n } of order?.stockTaken || []) {
    // si se quitó del inventario mientras tanto, no se vuelve a crear
    if ((await redis('HGET', STOCK_KEY, field)) !== null) await redis('HINCRBY', STOCK_KEY, field, String(n))
  }
}

// Devuelve el pedido con stockTaken al día. `prev` es como estaba guardado (null si es nuevo).
export async function syncStock(prev, order) {
  const holds = HOLDS.includes(order.status)
  if (!prev) {
    // Entregado que se recupera con "Deshacer", o pedidos viejos de un respaldo: no se descuentan otra vez
    if (order.status === 'entregado' && order.stockTaken) return order
    const old = Date.now() - new Date(order.createdAt || Date.now()).getTime() > DAY
    return { ...order, stockTaken: holds && (!old || order.stockTaken) ? await take(order) : undefined }
  }
  const held = HOLDS.includes(prev.status)
  if (!held && holds) return { ...order, stockTaken: await take(order) }
  if (held && !holds) { await giveBack(prev); return { ...order, stockTaken: undefined } }
  if (held && holds && prev.stockTaken && itemsKey(prev) !== itemsKey(order)) {
    await giveBack(prev)
    return { ...order, stockTaken: await take(order) }
  }
  return { ...order, stockTaken: prev.stockTaken }
}
