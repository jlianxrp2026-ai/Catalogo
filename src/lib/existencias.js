// Existencias, precios, fotos y perfumes nuevos que se manejan en /pedidos → Inventario.
// Si no responde, el catálogo se ve igual que siempre, con lo que trae productos.json.
import { useSyncExternalStore } from 'react'
import productosRaw from '../productos.json'
import { aplicarPrecios } from '../data/precios'
import { aplicarCambios } from '../data/cambios'

export const ENTREGA = '2 a 3 días hábiles'
export const productosBase = aplicarPrecios(productosRaw)

let stock = new Map()
let productos = productosBase
const subs = new Set()
let asked = false

async function load() {
  try {
    const res = await fetch('/api/existencias')
    if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) return
    const { disponibles, cambios } = await res.json()
    stock = new Map(Object.entries(disponibles || {}).map(([name, sizes]) => [name, new Map(Object.entries(sizes))]))
    productos = aplicarCambios(productosBase, cambios)
    subs.forEach((fn) => fn())
  } catch { /* sin conexión */ }
}
const subscribe = (fn) => {
  subs.add(fn)
  if (!asked) { asked = true; load() }
  return () => subs.delete(fn)
}

// Map: nombre del perfume → Map(presentación → 'hay' | 'pocas')
export const useExistencias = () => useSyncExternalStore(subscribe, () => stock)
export const useProductos = () => useSyncExternalStore(subscribe, () => productos)
