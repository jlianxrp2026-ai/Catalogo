// Dónde viven los pedidos:
//  - "cloud": en la base de datos (se ven en todos los equipos y llegan los del agente)
//  - "local": solo en este navegador (si la base de datos aún no está configurada)
//  - "login": la nube está lista pero falta la clave del panel
import { useCallback, useEffect, useRef, useState } from 'react'
import { loadOrders, saveOrders, STORAGE_KEY } from './orders'

const KEY_STORAGE = 'wf-pedidos-clave'
const UPLOADED_FLAG = 'wf-pedidos-subidos'
const POLL_MS = 15000

export const readKey = () => { try { return localStorage.getItem(KEY_STORAGE) || '' } catch { return '' } }
const writeKey = (k) => {
  try {
    if (k) localStorage.setItem(KEY_STORAGE, k)
    else localStorage.removeItem(KEY_STORAGE)
  } catch { /* sin almacenamiento */ }
}

const pushEndpoint = () => { try { return localStorage.getItem('wf-pedidos-push') || '' } catch { return '' } }

async function api(method, { key, body, query = '' } = {}) {
  const res = await fetch(`/api/pedidos${query}`, {
    method,
    headers: { 'x-clave': key, 'x-push-endpoint': pushEndpoint(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  })
  const type = res.headers.get('content-type') || ''
  // Sin funciones del servidor (p. ej. "npm run dev") la ruta no existe → modo local
  if (!type.includes('application/json')) return { status: 404, data: null }
  return { status: res.status, data: await res.json() }
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

export function useOrderStore({ onRemoteNew } = {}) {
  const [mode, setMode] = useState('loading')
  const [missing, setMissing] = useState([])
  const [orders, setOrdersState] = useState([])
  const [online, setOnline] = useState(true)
  const [saveError, setSaveError] = useState(false)
  const [loginError, setLoginError] = useState('')
  const [localPending, setLocalPending] = useState(0)

  const ordersRef = useRef([])
  const keyRef = useRef(readKey())
  const modeRef = useRef('loading')
  const inflight = useRef(0)
  const knownIds = useRef(null)
  const mineIds = useRef(new Set())
  const onRemoteNewRef = useRef(onRemoteNew)
  onRemoteNewRef.current = onRemoteNew

  const apply = useCallback((list) => { ordersRef.current = list; setOrdersState(list) }, [])
  const switchMode = (m) => { modeRef.current = m; setMode(m) }

  const pulling = useRef(false)
  const pull = useCallback(async () => {
    if (inflight.current || pulling.current) return
    pulling.current = true
    try {
      const { status, data } = await api('GET', { key: keyRef.current })
      setOnline(true)
      if (status === 200) {
        const list = data.orders || []
        if (knownIds.current) {
          const fresh = list.filter((o) => !knownIds.current.has(o.id) && !mineIds.current.has(o.id))
          if (fresh.length) onRemoteNewRef.current?.(fresh)
        }
        knownIds.current = new Set(list.map((o) => o.id))
        if (!inflight.current && !same(list, ordersRef.current)) apply(list)
        if (modeRef.current !== 'cloud') {
          switchMode('cloud')
          let flag = false
          try { flag = localStorage.getItem(UPLOADED_FLAG) === '1' } catch { /* */ }
          const local = loadOrders()
          setLocalPending(flag ? 0 : local.filter((o) => !list.some((r) => r.id === o.id)).length)
        }
      } else if (status === 401 || status === 429) {
        if (modeRef.current !== 'login') { switchMode('login'); setLoginError(status === 429 ? data.error : keyRef.current ? 'Clave incorrecta' : '') }
      } else if (modeRef.current === 'loading') {
        setMissing(data?.missing || [])
        switchMode('local')
        apply(loadOrders())
      }
    } catch {
      setOnline(false)
      if (modeRef.current === 'loading') { switchMode('local'); apply(loadOrders()) }
    } finally {
      pulling.current = false
    }
  }, [apply])

  useEffect(() => { pull() }, [pull])
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const onMsg = (e) => { if (e.data?.type === 'pedidos-actualizar') pull() }
    navigator.serviceWorker.addEventListener('message', onMsg)
    return () => navigator.serviceWorker.removeEventListener('message', onMsg)
  }, [pull])
  useEffect(() => {
    if (mode !== 'cloud') return
    const t = setInterval(pull, POLL_MS)
    const onFocus = () => pull()
    window.addEventListener('focus', onFocus)
    return () => { clearInterval(t); window.removeEventListener('focus', onFocus) }
  }, [mode, pull])

  // Modo local: guardar en el navegador y seguir otras pestañas
  useEffect(() => { if (mode === 'local') setSaveError(!saveOrders(orders)) }, [mode, orders])
  useEffect(() => {
    if (mode !== 'local') return
    const onStorage = (e) => { if (e.key === STORAGE_KEY) apply(loadOrders()) }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [mode, apply])

  // Igual que setState, pero en la nube manda solo los pedidos que cambiaron
  const setOrders = useCallback((update) => {
    const prev = ordersRef.current
    const next = typeof update === 'function' ? update(prev) : update
    apply(next)
    if (modeRef.current !== 'cloud') return
    const before = new Map(prev.map((o) => [o.id, o]))
    const changed = next.filter((o) => !same(before.get(o.id), o))
    const nextIds = new Set(next.map((o) => o.id))
    const removed = prev.filter((o) => !nextIds.has(o.id))
    changed.forEach((o) => { if (!before.has(o.id)) mineIds.current.add(o.id) })
    if (!changed.length && !removed.length) return
    inflight.current++
    ;(async () => {
      try {
        if (changed.length) {
          const { status, data } = await api('PUT', { key: keyRef.current, body: { orders: changed } })
          if (status !== 200) throw new Error()
          // El servidor puede asignar el número del pedido
          const byId = new Map(data.orders.map((o) => [o.id, o]))
          apply(ordersRef.current.map((o) => (byId.has(o.id) && byId.get(o.id).number !== o.number ? { ...o, number: byId.get(o.id).number } : o)))
        }
        for (const o of removed) await api('DELETE', { key: keyRef.current, query: `?id=${encodeURIComponent(o.id)}` })
        setSaveError(false)
        setOnline(true)
      } catch {
        setSaveError(true)
      } finally {
        inflight.current--
        if (!inflight.current) pull()
      }
    })()
  }, [apply, pull])

  const login = async (key) => {
    keyRef.current = key.trim()
    const { status, data } = await api('GET', { key: keyRef.current, query: '?login=1' }).catch(() => ({ status: 0 }))
    if (status === 200) { writeKey(keyRef.current); setLoginError(''); knownIds.current = null; await pull() }
    else setLoginError(status === 401 ? 'Clave incorrecta' : status === 429 ? data.error : 'No hay conexión, intenta de nuevo')
  }
  const logout = () => { writeKey(''); keyRef.current = ''; apply([]); knownIds.current = null; switchMode('login') }

  const uploadLocal = async () => {
    const remoteIds = new Set(ordersRef.current.map((o) => o.id))
    const local = loadOrders().filter((o) => !remoteIds.has(o.id))
    if (local.length) {
      const { status } = await api('PUT', { key: keyRef.current, body: { orders: local } })
      if (status !== 200) return false
    }
    try { localStorage.setItem(UPLOADED_FLAG, '1') } catch { /* */ }
    setLocalPending(0)
    await pull()
    return true
  }
  const dismissLocal = () => { try { localStorage.setItem(UPLOADED_FLAG, '1') } catch { /* */ } setLocalPending(0) }

  return { mode, missing, orders, setOrders, online, saveError, login, logout, loginError, localPending, uploadLocal, dismissLocal, refresh: pull }
}
