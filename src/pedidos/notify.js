// Avisos de la computadora (notificaciones de Windows / macOS) y la app instalable
import { useCallback, useEffect, useRef, useState } from 'react'
import { readKey } from './store'

const PUSH_KEY = 'wf-pedidos-push'
export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

function b64ToBytes(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4)
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}
async function pushApi(method, body, query = '') {
  const res = await fetch(`/api/push${query}`, { method, headers: { 'x-clave': readKey(), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Error ${res.status}`)
  return data
}
const deviceName = () => {
  const ua = navigator.userAgent
  const os = /Android/.test(ua) ? 'Android' : isIOS() ? 'iPhone/iPad' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : 'Equipo'
  const br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : ''
  return `${os}${br ? ` · ${br}` : ''}`
}

const SETTINGS_KEY = 'wf-pedidos-avisos'
const LOG_KEY = 'wf-pedidos-avisos-log'
export const REMINDER_OPTIONS = { 0: 'Nunca', 30: 'Cada 30 min', 60: 'Cada hora', 120: 'Cada 2 horas', 240: 'Cada 4 horas' }

const read = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback } catch { return fallback } }
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* sin almacenamiento */ } }

let swReg = null
export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return
  navigator.serviceWorker.register('/pedidos-sw.js', { scope: '/pedidos/' }).then((r) => { swReg = r }).catch(() => {})
}

// Sonido corto de campanita (sin archivos)
function chime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    ;[880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = f
      o.type = 'sine'
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.16)
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + i * 0.16 + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.16 + 0.5)
      o.connect(g).connect(ctx.destination)
      o.start(ctx.currentTime + i * 0.16)
      o.stop(ctx.currentTime + i * 0.16 + 0.55)
    })
    setTimeout(() => ctx.close(), 1200)
  } catch { /* sin audio */ }
}

export function useNotifications() {
  const supported = typeof window !== 'undefined' && 'Notification' in window
  const [permission, setPermission] = useState(supported ? Notification.permission : 'unsupported')
  const [settings, setSettingsState] = useState(() => read(SETTINGS_KEY, { reminderMin: 60, sound: true, lastReminder: 0 }))
  const [log, setLog] = useState(() => read(LOG_KEY, []))
  const [unread, setUnread] = useState(0)
  const settingsRef = useRef(settings)
  settingsRef.current = settings

  const setSettings = (patch) => setSettingsState((s) => { const n = { ...s, ...patch }; write(SETTINGS_KEY, n); return n })

  const request = async () => {
    if (!supported) return 'unsupported'
    const p = await Notification.requestPermission()
    setPermission(p)
    return p
  }

  // Muestra el aviso en la computadora y lo deja en la lista de avisos de la app
  const recent = useRef(new Map())
  const notify = useCallback(({ title, body, tag, kind = 'info', sound = false }) => {
    // El mismo aviso no se repite en menos de 30 s
    const dedupe = tag || title
    if (Date.now() - (recent.current.get(dedupe) || 0) < 30000) return
    recent.current.set(dedupe, Date.now())
    const entry = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, title, body, kind, at: new Date().toISOString() }
    setLog((l) => { const n = [entry, ...l].slice(0, 30); write(LOG_KEY, n); return n })
    setUnread((u) => u + 1)
    if (sound && settingsRef.current.sound) chime()
    if (!supported || Notification.permission !== 'granted') return
    if (kind === 'new' && pushRef.current === 'activo') return
    const opts = { body, tag, icon: '/icons/pedidos-192.png', badge: '/icons/pedidos-192.png', renotify: Boolean(tag), data: { url: '/pedidos/' } }
    if (swReg?.showNotification) swReg.showNotification(title, opts).catch(() => { try { new Notification(title, opts) } catch { /* */ } })
    else { try { new Notification(title, opts) } catch { /* */ } }
  }, [supported])

  // Avisos push: llegan aunque la app esté cerrada
  const [push, setPush] = useState(() => {
    if (!pushSupported()) return isIOS() && !isStandalone() ? 'ios-instalar' : 'no-soportado'
    try { return localStorage.getItem(PUSH_KEY) && Notification.permission === 'granted' ? 'activo' : 'inactivo' } catch { return 'inactivo' }
  })
  const pushRef = useRef(push)
  pushRef.current = push

  const enablePush = async () => {
    if (!pushSupported()) return false
    try {
      setPush('activando')
      const p = await Notification.requestPermission()
      setPermission(p)
      if (p !== 'granted') { setPush(p === 'denied' ? 'bloqueado' : 'inactivo'); return false }
      registerServiceWorker()
      const reg = await navigator.serviceWorker.ready
      const { publicKey } = await pushApi('GET')
      let sub = await reg.pushManager.getSubscription()
      if (sub && localStorage.getItem('wf-pedidos-push-key') !== publicKey) { await sub.unsubscribe(); sub = null }
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) })
      await pushApi('POST', { subscription: sub.toJSON(), device: deviceName() })
      localStorage.setItem(PUSH_KEY, sub.endpoint)
      localStorage.setItem('wf-pedidos-push-key', publicKey)
      setPush('activo')
      return true
    } catch (err) {
      console.error(err)
      setPush('error')
      return false
    }
  }
  const disablePush = async () => {
    try {
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.getSubscription()
      if (sub) { await pushApi('DELETE', { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe() }
    } catch { /* */ }
    try { localStorage.removeItem(PUSH_KEY) } catch { /* */ }
    setPush('inactivo')
  }
  const testPush = async () => {
    const endpoint = (() => { try { return localStorage.getItem(PUSH_KEY) } catch { return null } })()
    if (!endpoint) return false
    try { return (await pushApi('POST', { endpoint }, '?prueba=1')).ok } catch { return false }
  }
  // Mantiene registrado este dispositivo (por si el navegador renovó la suscripción)
  useEffect(() => {
    if (push !== 'activo') return
    const t = setTimeout(() => { enablePush().catch(() => {}) }, 3000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const markRead = () => setUnread(0)
  const clearLog = () => { setLog([]); write(LOG_KEY, []); setUnread(0) }

  return { supported, permission, request, settings, setSettings, notify, log, unread, markRead, clearLog, push, enablePush, disablePush, testPush }
}

// Recordatorio periódico de pedidos por entregar
export function useReminders(notifyApi, summary) {
  const summaryRef = useRef(summary)
  summaryRef.current = summary
  const { settings, setSettings, notify } = notifyApi
  useEffect(() => {
    const check = () => {
      const { pending, late, dueToday } = summaryRef.current
      const every = Number(settings.reminderMin) || 0
      if (!every || !pending || summaryRef.current.loading) return
      if (Date.now() - (settings.lastReminder || 0) < every * 60000) return
      setSettings({ lastReminder: Date.now() })
      notify({
        title: `📦 ${pending} pedido${pending > 1 ? 's' : ''} por entregar`,
        body: [late ? `⚠️ ${late} atrasado${late > 1 ? 's' : ''}` : null, dueToday ? `${dueToday} para hoy` : null].filter(Boolean).join(' · ') || 'Revisa tu lista de pedidos',
        tag: 'recordatorio',
        kind: late ? 'warn' : 'info',
      })
    }
    const first = setTimeout(check, 4000)
    const t = setInterval(check, 60000)
    return () => { clearTimeout(first); clearInterval(t) }
  }, [settings.reminderMin, settings.lastReminder, setSettings, notify])
}

// Botón "Instalar app" (Chrome / Edge en la computadora, Android)
export function useInstallPrompt() {
  const [prompt, setPrompt] = useState(null)
  const [installed, setInstalled] = useState(() => window.matchMedia?.('(display-mode: standalone)').matches)
  useEffect(() => {
    const onPrompt = (e) => { e.preventDefault(); setPrompt(e) }
    const onInstalled = () => { setInstalled(true); setPrompt(null) }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled) }
  }, [])
  const install = async () => { if (!prompt) return; prompt.prompt(); await prompt.userChoice.catch(() => {}); setPrompt(null) }
  return { canInstall: Boolean(prompt) && !installed, installed, install }
}
