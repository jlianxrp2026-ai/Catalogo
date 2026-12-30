// Existencias, precios, fotos y perfumes nuevos del negocio (api/inventario)
import { useCallback, useEffect, useMemo, useState } from 'react'
import { productosBase } from '../lib/existencias'
import { aplicarCambios } from '../data/cambios'
import { readKey } from './store'

async function call(method, body) {
  let res
  try {
    res = await fetch('/api/inventario', {
      method,
      headers: { 'x-clave': readKey(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    })
  } catch { throw new Error('No hay conexión, intenta de nuevo.') }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'No se pudo guardar, intenta de nuevo.')
  return data
}

export function useInventario(cloud) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    try { setData(await call('GET')); setError('') } catch (e) { setError(e.message) }
  }, [])
  useEffect(() => {
    if (!cloud) return
    refresh()
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [cloud, refresh])

  const productos = useMemo(() => aplicarCambios(productosBase, data?.cambios), [data])
  // Map: nombre → Map(presentación → unidades)
  const stock = useMemo(() => {
    const m = new Map()
    for (const s of data?.stock || []) m.set(s.name, (m.get(s.name) || new Map()).set(s.size, s.qty))
    return m
  }, [data])
  const cambios = useMemo(() => new Map((data?.cambios || []).map((c) => [c.id, c])), [data])

  const save = async (body) => { setData(await call('PUT', body)); setError('') }
  const remove = async (id) => { setData(await call('DELETE', { id })); setError('') }
  return { ready: data !== null, error, productos, stock, cambios, refresh, save, remove }
}

// Achica la foto y la pasa a JPEG con fondo blanco, como las demás del catálogo
export async function preparePhoto(file) {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const k = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * k))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * k))
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.86)
  } finally { URL.revokeObjectURL(url) }
}
