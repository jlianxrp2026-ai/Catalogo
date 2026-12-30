import { useCallback, useEffect, useState } from 'react'
import { readKey } from './store'

async function call(method, body) {
  let res
  try {
    res = await fetch('/api/sistema', { method, headers: { 'x-clave': readKey(), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body), cache: 'no-store' })
  } catch { throw new Error('No hay conexión, intenta de nuevo.') }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'No se pudo guardar, intenta de nuevo.')
  return data
}

// Enlace con el sistema de la tienda (api/sistema): estado, perfumes enlazados y facturas de los pedidos web
export function useSistema(cloud) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const refresh = useCallback(async () => {
    try { setData(await call('GET')); setError('') } catch (e) { setError(e.message) }
  }, [])
  useEffect(() => {
    if (!cloud) return
    refresh()
    const t = setInterval(refresh, 60000)
    return () => clearInterval(t)
  }, [cloud, refresh])
  const save = async (body) => { const d = await call('PUT', body); setData(d); setError(''); return d }
  return { data, error, refresh, save }
}
