// Existencias que se manejan en /pedidos → Inventario. Si no responde, el catálogo se ve igual que siempre, sin etiquetas.
import { useSyncExternalStore } from 'react'

export const ENTREGA = '2 a 3 días hábiles'

let stock = new Map()
const subs = new Set()
let asked = false

async function load() {
  try {
    const res = await fetch('/api/existencias')
    if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) return
    const { disponibles } = await res.json()
    stock = new Map(Object.entries(disponibles || {}).map(([name, sizes]) => [name, new Map(Object.entries(sizes))]))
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
