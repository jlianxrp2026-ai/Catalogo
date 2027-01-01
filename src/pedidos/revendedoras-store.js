import { useCallback, useEffect, useState } from 'react'
import { readKey } from './store'

async function call(method, body) {
  let res
  try {
    res = await fetch('/api/revendedoras', { method, headers: { 'x-clave': readKey(), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body), cache: 'no-store' })
  } catch { throw new Error('No hay conexión, intenta de nuevo.') }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'No se pudo guardar, intenta de nuevo.')
  return data
}

// Solicitudes de la página /revendedoras (api/revendedoras)
export function useRevendedoras(cloud) {
  const [datos, setDatos] = useState(null) // { solicitudes, siguiente }
  const [error, setError] = useState('')
  const refresh = useCallback(async () => {
    try { setDatos(await call('GET')); setError('') } catch (e) { setError(e.message) }
  }, [])
  useEffect(() => {
    if (!cloud) return
    refresh()
    const t = setInterval(() => { if (!document.hidden) refresh() }, 120000)
    return () => clearInterval(t)
  }, [cloud, refresh])
  const hacer = async (method, body) => { setDatos(await call(method, body)); setError('') }
  return { datos, error, refresh, hacer }
}
