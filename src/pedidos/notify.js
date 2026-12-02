// Avisos de la computadora (notificaciones de Windows / macOS) y la app instalable
import { useCallback, useEffect, useRef, useState } from 'react'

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
    const opts = { body, tag, icon: '/icons/pedidos-192.png', badge: '/icons/pedidos-192.png', renotify: Boolean(tag), data: { url: '/pedidos/' } }
    if (swReg?.showNotification) swReg.showNotification(title, opts).catch(() => { try { new Notification(title, opts) } catch { /* */ } })
    else { try { new Notification(title, opts) } catch { /* */ } }
  }, [supported])

  const markRead = () => setUnread(0)
  const clearLog = () => { setLog([]); write(LOG_KEY, []); setUnread(0) }

  return { supported, permission, request, settings, setSettings, notify, log, unread, markRead, clearLog }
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
