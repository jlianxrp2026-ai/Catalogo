// Reseñas publicadas (api/resenas). Si no responde, la página se ve igual, sin reseñas.
import { useSyncExternalStore } from 'react'

let resenas = []
let asked = false
const subs = new Set()

async function load() {
  try {
    const res = await fetch('/api/resenas')
    if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) return
    resenas = (await res.json()).resenas || []
    subs.forEach((fn) => fn())
  } catch { /* sin conexión */ }
}
const subscribe = (fn) => {
  subs.add(fn)
  if (!asked) { asked = true; load() }
  return () => subs.delete(fn)
}
export const useResenas = () => useSyncExternalStore(subscribe, () => resenas)

export async function enviarResena(datos) {
  let res
  try {
    res = await fetch('/api/resenas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) })
  } catch { throw new Error('No hay conexión, intenta de nuevo.') }
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'No se pudo enviar, intenta de nuevo.')
}
