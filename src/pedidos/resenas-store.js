import { useCallback, useEffect, useState } from 'react'
import { readKey } from './store'

async function call(method, body) {
  let res
  try {
    res = await fetch('/api/resenas?panel=1', { method, headers: { 'x-clave': readKey(), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body), cache: 'no-store' })
  } catch { throw new Error('No hay conexión, intenta de nuevo.') }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'No se pudo guardar, intenta de nuevo.')
  return data.resenas
}

// Reseñas de clientes (api/resenas): las que llegan de la página y las que se agregan desde capturas
export function useResenas(cloud) {
  const [resenas, setResenas] = useState(null)
  const [error, setError] = useState('')
  const refresh = useCallback(async () => {
    try { setResenas(await call('GET')); setError('') } catch (e) { setError(e.message) }
  }, [])
  useEffect(() => {
    if (!cloud) return
    refresh()
    const t = setInterval(() => { if (!document.hidden) refresh() }, 120000)
    return () => clearInterval(t)
  }, [cloud, refresh])
  const hacer = async (method, body) => { setResenas(await call(method, body)); setError('') }
  return { resenas, error, refresh, hacer }
}
