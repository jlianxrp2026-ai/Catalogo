// Inventario del negocio: existencias, precios, fotos y perfumes nuevos (protegido con la clave del panel)
//  GET                → { stock, cambios }
//  PUT                → guarda un perfume; solo hace falta mandar lo que cambia
//    { id,                                     (sin id = perfume nuevo)
//      nuevo: { name, brand, category, subcategory, description },   (solo perfumes agregados desde el panel)
//      prices: { presentación: número | null },                      (null = "Cotizar en tienda")
//      stock:  { presentación: { qty } | { delta } | null },         (null = no llevar esa presentación)
//      photo:  'data:image/jpeg;base64,…' | null }                   (null = volver a la foto original)
//  DELETE { id }      → borra un perfume agregado desde el panel
import { json, panelGuard, redis } from './_db.js'
import { allChanges, BASE, deleteChange, nextId, readPhoto, retirePhoto, saveChange, savePhoto } from './_catalogo.js'
import { addQty, allStock, fieldOf, renameStock, setQty, STOCK_KEY } from './_inventario.js'
import { aplicarCambios, SIZES } from '../src/data/cambios.js'

const CATEGORIES = ['Árabes', 'Diseñador', 'Nicho']
const GENDERS = ['Damas', 'Caballeros']
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v)
const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
const okPrice = (v) => v === null || (typeof v === 'number' && v > 0 && v <= 100000)
const okQty = (v) => v === null || (isObj(v) && (Number.isInteger(v.qty) ? v.qty >= 0 && v.qty <= 9999 : Number.isInteger(v.delta) && Math.abs(v.delta) <= 9999))
const state = async () => {
  const [stock, cambios] = await Promise.all([allStock(), allChanges()])
  return json({ stock, cambios })
}

export async function GET(request) {
  return (await panelGuard(request)) || state()
}

export async function PUT(request) {
  const blocked = await panelGuard(request)
  if (blocked) return blocked
  const b = await request.json().catch(() => null)
  const bad = (error) => json({ error }, 400)
  if (!isObj(b)) return bad('Datos inválidos')

  const changes = await allChanges()
  const products = aplicarCambios(BASE, changes)
  const isNew = b.id === undefined
  const product = products.find((p) => p.id === b.id)
  const prev = changes.find((c) => c.id === b.id)
  if (!isNew && !product) return bad('Ese perfume ya no existe')

  // Todo se revisa antes de guardar algo
  const prices = isObj(b.prices) ? b.prices : {}
  const stock = isObj(b.stock) ? b.stock : {}
  const sizes = product ? product.options.map((o) => o.size) : SIZES
  if (![...Object.keys(prices), ...Object.keys(stock)].every((s) => sizes.includes(s))) return bad('Esa presentación no existe')
  if (!Object.values(prices).every(okPrice)) return bad('Revisa los precios: deben ser mayores que 0')
  if (!Object.values(stock).every(okQty)) return bad('Revisa las unidades')
  const photo = b.photo ? readPhoto(b.photo) : null
  if (b.photo && !photo) return bad('No se pudo leer la foto')

  let nuevo = prev?.nuevo
  if (isNew || (nuevo && isObj(b.nuevo))) {
    const n = isObj(b.nuevo) ? b.nuevo : {}
    nuevo = {
      name: text(n.name, 80),
      brand: text(n.brand, 50) || undefined,
      category: n.category,
      subcategory: GENDERS.includes(n.subcategory) ? n.subcategory : undefined,
      description: text(n.description, 600),
    }
    if (!nuevo.name) return bad('Escribe el nombre del perfume')
    if (!CATEGORIES.includes(nuevo.category)) return bad('Elige la colección')
    if (products.some((p) => p.id !== b.id && p.name.toLowerCase() === nuevo.name.toLowerCase())) return bad('Ya hay un perfume con ese nombre')
  }

  const next = { ...prev, id: isNew ? await nextId() : b.id, nuevo, prices: { ...prev?.prices, ...prices } }
  if (photo) next.foto = await savePhoto(photo)
  else if (b.photo === null) delete next.foto
  await saveChange(next)
  if (prev?.foto && prev.foto !== next.foto) await retirePhoto(prev.foto)

  const name = nuevo?.name || product.name
  if (product && product.name !== name) await renameStock(product.name, name)
  for (const [size, v] of Object.entries(stock)) {
    const field = fieldOf(name, size)
    if (v === null) await redis('HDEL', STOCK_KEY, field)
    else if (Number.isInteger(v.qty)) await setQty(field, v.qty)
    else await addQty(field, v.delta)
  }
  return state()
}

export async function DELETE(request) {
  const blocked = await panelGuard(request)
  if (blocked) return blocked
  const b = await request.json().catch(() => null)
  const c = (await allChanges()).find((x) => x.id === b?.id)
  if (!c?.nuevo) return json({ error: 'Solo se pueden borrar los perfumes agregados desde el panel' }, 400)
  await deleteChange(c.id)
  if (c.foto) await retirePhoto(c.foto)
  await redis('HDEL', STOCK_KEY, ...SIZES.map((s) => fieldOf(c.nuevo.name, s)))
  return state()
}
