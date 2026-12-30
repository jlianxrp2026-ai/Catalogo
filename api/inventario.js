// Inventario del negocio (protegido con la clave del panel)
//  GET                               → [{ name, size, qty }]
//  PUT    { name, size, qty }        → fija la cantidad
//  PUT    { name, size, delta }      → suma o resta
//  DELETE { name, size }             → deja de llevar esa presentación
import { json, panelGuard, redis } from './_db.js'
import { addQty, allStock, fieldOf, isValidField, setQty, STOCK_KEY } from './_inventario.js'

const MAX = 9999

export async function GET(request) {
  const blocked = await panelGuard(request)
  if (blocked) return blocked
  return json({ stock: await allStock() })
}

export async function PUT(request) {
  const blocked = await panelGuard(request)
  if (blocked) return blocked
  const b = await request.json().catch(() => null)
  const field = fieldOf(b?.name, b?.size)
  if (!isValidField(field)) return json({ error: 'Ese perfume o presentación no está en el catálogo' }, 400)
  if (Number.isInteger(b.qty) && b.qty >= 0 && b.qty <= MAX) await setQty(field, b.qty)
  else if (Number.isInteger(b.delta) && Math.abs(b.delta) <= MAX) await addQty(field, b.delta)
  else return json({ error: 'Cantidad inválida' }, 400)
  return json({ stock: await allStock() })
}

export async function DELETE(request) {
  const blocked = await panelGuard(request)
  if (blocked) return blocked
  const b = await request.json().catch(() => null)
  await redis('HDEL', STOCK_KEY, fieldOf(b?.name, b?.size))
  return json({ stock: await allStock() })
}
