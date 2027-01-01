import { useEffect, useMemo, useRef, useState } from 'react'
import './pedidos.css'
import {
  CHANNELS, DELIVERIES, PAYMENTS, STATUSES, STATUS_FLOW,
  customerMessage, dayOf, download, emptyOrder, formatDate, formatQ, formatTime, itemsCount, itemsTotal,
  newId, orderTotal, parseFreeText, parseWhatsAppOrder, toCSV, todayISO, toISODate, waLink,
} from './orders'
import { useOrderStore } from './store'
import Inventario from './Inventario'
import { useInventario } from './inventario-store'
import Resenas from './Resenas'
import { useResenas } from './resenas-store'
import Revendedoras from './Revendedoras'
import { useRevendedoras } from './revendedoras-store'
import { normalizarRef } from '../lib/referido'
import Sistema from './Sistema'
import { useSistema } from './sistema-store'
import { REMINDER_OPTIONS, registerServiceWorker, useInstallPrompt, useNotifications, useReminders } from './notify'

const ACTIVE = ['pendiente', 'preparando', 'listo']
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

const WaIcon = (p) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}><path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.7.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35zM12.04 21.5h-.01a9.43 9.43 0 0 1-4.81-1.32l-.35-.2-3.57.93.95-3.48-.22-.36a9.42 9.42 0 0 1-1.45-5.03c0-5.2 4.24-9.44 9.46-9.44a9.4 9.4 0 0 1 6.68 2.77 9.38 9.38 0 0 1 2.77 6.68c0 5.21-4.24 9.45-9.45 9.45zm8.04-17.49A11.3 11.3 0 0 0 12.04.67C5.77.67.67 5.77.67 12.03c0 2 .52 3.96 1.52 5.68L.57 23.33l5.75-1.51a11.34 11.34 0 0 0 5.72 1.46h.01c6.26 0 11.36-5.1 11.36-11.36a11.3 11.3 0 0 0-3.33-8.04z" /></svg>
)

const ChannelIcon = ({ channel, size = 16 }) => (channel === 'whatsapp' ? <WaIcon width={size} height={size} /> : channel === 'tienda' ? '🏬' : channel === 'web' ? '🌐' : channel === 'agente' ? '🤖' : '💬')

export default function PedidosApp() {
  const notifyApi = useNotifications()
  const { notify } = notifyApi
  const store = useOrderStore({
    onRemoteNew: (fresh) => fresh.forEach((o) => notify({
      title: `🛍️ Nuevo pedido #${o.number}${o.channel === 'agente' ? ' · Agente IA' : o.channel === 'web' ? ' · Página web' : ''}`,
      body: `${o.customer.name || 'Cliente'} — ${o.items.filter((i) => i.name).map((i) => `${i.qty}× ${i.name}`).join(', ') || 'sin productos'} — ${formatQ(orderTotal(o))}`,
      tag: o.id,
      kind: 'new',
      sound: true,
    })),
  })
  const { orders, setOrders, saveError, mode } = store
  const inventario = useInventario(mode === 'cloud')
  const sistema = useSistema(mode === 'cloud')
  const resenas = useResenas(mode === 'cloud')
  const revendedoras = useRevendedoras(mode === 'cloud')
  const solicitudes = revendedoras.datos?.solicitudes.filter((s) => s.estado === 'nueva').length || 0
  const porRevisar = resenas.resenas?.filter((r) => r.estado === 'pendiente').length || 0
  const { productos } = inventario
  const install = useInstallPrompt()
  const [alertsOpen, setAlertsOpen] = useState(false)
  const [pushBannerHidden, setPushBannerHidden] = useState(false)
  useEffect(() => { registerServiceWorker() }, [])
  // El aviso de una solicitud abre directo la pestaña Revendedoras
  const [section, setSection] = useState(window.location.hash === '#revendedoras' ? 'revendedoras' : 'pedidos')
  useEffect(() => {
    const ir = (e) => { if (e.data?.type === 'pedidos-ir' && e.data.url?.endsWith('#revendedoras')) setSection('revendedoras') }
    navigator.serviceWorker?.addEventListener('message', ir)
    return () => navigator.serviceWorker?.removeEventListener('message', ir)
  }, [])
  const [view, setView] = useState('activos')
  const [channel, setChannel] = useState('todos')
  const [range, setRange] = useState('todas')
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState(null)
  const [pasteOpen, setPasteOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [toast, setToast] = useState(null)
  const toastTimer = useRef(null)
  const importRef = useRef(null)

  const today = todayISO()

  const showToast = (t) => {
    clearTimeout(toastTimer.current)
    setToast(t)
    toastTimer.current = setTimeout(() => setToast(null), t.action ? 6000 : 2600)
  }

  const stats = useMemo(() => {
    const active = orders.filter((o) => ACTIVE.includes(o.status))
    return {
      pending: active.length,
      late: active.filter((o) => o.dueDate && o.dueDate < today).length,
      dueTodayOnly: active.filter((o) => o.dueDate === today).length,
      dueToday: active.filter((o) => o.dueDate && o.dueDate <= today).length,
      deliveredToday: orders.filter((o) => o.status === 'entregado' && dayOf(o.deliveredAt) === today).length,
      salesToday: orders.filter((o) => o.status !== 'cancelado' && dayOf(o.createdAt) === today).reduce((s, o) => s + orderTotal(o), 0),
    }
  }, [orders, today])

  useReminders(notifyApi, { pending: stats.pending, late: stats.late, dueToday: stats.dueTodayOnly, loading: mode === 'loading' || mode === 'login' })

  const visible = useMemo(() => {
    const q = norm(query.trim())
    const weekAgo = toISODate(new Date(Date.now() - 6 * 864e5))
    const monthStart = today.slice(0, 8) + '01'
    const list = orders.filter((o) => {
      if (view === 'activos' && !ACTIVE.includes(o.status)) return false
      if (view === 'entregados' && o.status !== 'entregado') return false
      if (view === 'cancelados' && o.status !== 'cancelado') return false
      if (channel !== 'todos' && o.channel !== channel) return false
      const day = o.dueDate || dayOf(o.createdAt) || ''
      if (range === 'hoy' && day !== today) return false
      if (range === 'semana' && (day < weekAgo || day > today)) return false
      if (range === 'mes' && day < monthStart) return false
      if (q) {
        const hay = norm([o.number, o.ref, o.customer.name, o.customer.phone, o.notes, o.address, ...o.items.map((i) => `${i.name} ${i.variant}`)].join(' '))
        if (!hay.includes(q)) return false
      }
      return true
    })
    // Pendientes: primero lo que hay que entregar antes. Lo demás: lo más reciente arriba
    return list.sort(view === 'activos'
      ? (a, b) => (a.dueDate || '9').localeCompare(b.dueDate || '9') || STATUS_FLOW.indexOf(b.status) - STATUS_FLOW.indexOf(a.status) || a.number - b.number
      : (a, b) => (b.deliveredAt || b.createdAt || '').localeCompare(a.deliveredAt || a.createdAt || ''))
  }, [orders, view, channel, range, query, today])

  const counts = useMemo(() => ({
    activos: orders.filter((o) => ACTIVE.includes(o.status)).length,
    entregados: orders.filter((o) => o.status === 'entregado').length,
    cancelados: orders.filter((o) => o.status === 'cancelado').length,
    todos: orders.length,
  }), [orders])

  const saveOrder = (draft) => {
    const now = new Date().toISOString()
    const items = draft.items.filter((i) => i.name.trim()).map((i) => ({ ...i, name: i.name.trim(), qty: Math.max(1, Number(i.qty) || 1) }))
    const { parseNote: _note, ...rest } = draft
    const clean = { ...rest, items, customer: { name: draft.customer.name.trim(), phone: draft.customer.phone.trim() } }
    if (clean.status === 'entregado' && !clean.deliveredAt) clean.deliveredAt = now
    if (clean.status !== 'entregado') clean.deliveredAt = null
    if (draft.id) {
      setOrders((list) => list.map((o) => (o.id === draft.id ? clean : o)))
      showToast({ text: `Pedido #${clean.number} actualizado` })
    } else {
      const number = orders.reduce((m, o) => Math.max(m, o.number || 0), 0) + 1
      const created = { ...clean, id: newId(), number, createdAt: now, history: [{ status: clean.status, at: now }] }
      setOrders((list) => [created, ...list])
      showToast({ text: `Pedido #${number} guardado` })
    }
    setEditing(null)
  }

  const setStatus = (order, status) => {
    const now = new Date().toISOString()
    const prev = order
    setOrders((list) => list.map((o) => (o.id === order.id
      ? { ...o, status, deliveredAt: status === 'entregado' ? now : null, history: [...(o.history || []), { status, at: now }] }
      : o)))
    if (status === 'entregado') {
      showToast({
        text: `#${order.number} marcado como entregado`,
        action: { label: 'Deshacer', run: () => setOrders((list) => list.map((o) => (o.id === prev.id ? prev : o))) },
        wa: order.customer.phone ? waLink(order.customer.phone, customerMessage(order, 'entregado')) : null,
      })
    }
  }

  const togglePaid = (order) => setOrders((list) => list.map((o) => (o.id === order.id ? { ...o, paid: !o.paid } : o)))

  const removeOrder = (order) => {
    if (!window.confirm(`¿Borrar el pedido #${order.number} de ${order.customer.name || 'cliente'}? No se puede recuperar.`)) return
    setOrders((list) => list.filter((o) => o.id !== order.id))
    setEditing(null)
    showToast({ text: `Pedido #${order.number} borrado`, action: { label: 'Deshacer', run: () => setOrders((list) => [order, ...list]) } })
  }

  const exportBackup = () => {
    download(`pedidos-respaldo-${today}.json`, JSON.stringify({ app: 'wf-pedidos', version: 1, exportedAt: new Date().toISOString(), orders }, null, 2), 'application/json')
    setMenuOpen(false)
  }
  const exportCSV = () => {
    download(`pedidos-${today}.csv`, toCSV(visible), 'text/csv;charset=utf-8')
    setMenuOpen(false)
  }
  const importBackup = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const data = JSON.parse(await file.text())
      const incoming = Array.isArray(data) ? data : data.orders
      if (!Array.isArray(incoming)) throw new Error('formato')
      const ids = new Set(orders.map((o) => o.id))
      const fresh = incoming.filter((o) => o && o.id && o.customer && Array.isArray(o.items) && !ids.has(o.id))
      setOrders((list) => [...fresh, ...list])
      showToast({ text: `Respaldo cargado: ${fresh.length} pedido${fresh.length === 1 ? '' : 's'} nuevo${fresh.length === 1 ? '' : 's'}` })
    } catch {
      showToast({ text: 'Ese archivo no es un respaldo de pedidos válido' })
    }
    setMenuOpen(false)
  }

  if (mode === 'loading') return <div className="po-loading"><img src="/logo-wf.png" alt="" /><span>Cargando pedidos…</span></div>
  if (mode === 'login') return <LoginScreen onLogin={store.login} error={store.loginError} />

  return (
    <div className="po">
      <header className="po-head">
        <a className="po-brand" href="/" title="Ir al catálogo">
          <img src="/logo-wf.png" alt="" />
          <span>
            <strong>Pedidos</strong>
            <small>World Fragance</small>
          </span>
        </a>
        <div className="po-head-actions">
          <span className={`po-sync ${mode === 'cloud' ? (store.online ? 'ok' : 'off') : 'local'}`} title={mode === 'cloud' ? 'Los pedidos se guardan en internet y se ven en todos tus equipos' : 'Los pedidos se guardan solo en este equipo'}>
            {mode === 'cloud' ? (store.online ? '☁️ En la nube' : '⚠️ Sin conexión') : '💻 Solo este equipo'}
          </span>
          {install.canInstall && <button className="po-btn po-btn-ghost po-hide-sm" onClick={install.install}>⬇ Instalar app</button>}
          <button className="po-icon-btn po-bell" onClick={() => { setAlertsOpen(true); notifyApi.markRead() }} aria-label="Avisos">
            🔔{notifyApi.unread > 0 && <em>{notifyApi.unread > 9 ? '9+' : notifyApi.unread}</em>}
          </button>
          <button className="po-btn po-btn-ghost po-hide-sm" onClick={() => setPasteOpen(true)}><WaIcon /> Pegar de WhatsApp</button>
          <button className="po-btn po-btn-solid po-hide-sm" onClick={() => setEditing(emptyOrder('whatsapp'))}>+ Nuevo pedido</button>
          <div className="po-menu">
            <button className="po-icon-btn" onClick={() => setMenuOpen((v) => !v)} aria-label="Más opciones" aria-expanded={menuOpen}>⋯</button>
            {menuOpen && (
              <>
                <div className="po-menu-scrim" onClick={() => setMenuOpen(false)} />
                <div className="po-menu-pop" role="menu">
                  <button role="menuitem" onClick={exportCSV}>Descargar lista para Excel (.csv)</button>
                  <button role="menuitem" onClick={exportBackup}>Guardar respaldo (.json)</button>
                  <button role="menuitem" onClick={() => importRef.current?.click()}>Cargar respaldo…</button>
                  {install.canInstall && <button role="menuitem" onClick={() => { install.install(); setMenuOpen(false) }}>Instalar como app</button>}
                  <a role="menuitem" href="/">Abrir el catálogo</a>
                  {mode === 'cloud' && <button role="menuitem" onClick={() => { setMenuOpen(false); store.logout() }}>Cerrar sesión en este equipo</button>}
                </div>
              </>
            )}
            <input ref={importRef} type="file" accept="application/json,.json" hidden onChange={importBackup} />
          </div>
        </div>
      </header>

      {saveError && <p className="po-alert">{mode === 'cloud' ? 'No se pudo guardar el último cambio en la nube. Revisa tu internet; se reintentará al hacer otro cambio.' : 'No se pudo guardar en este navegador (¿modo incógnito o sin espacio?). Descarga un respaldo para no perder tus pedidos.'}</p>}
      {mode === 'local' && (
        <p className="po-banner">💻 Por ahora los pedidos se guardan <strong>solo en este equipo</strong>. Al conectar la base de datos en Vercel{store.missing.length ? ` (falta: ${store.missing.join(' y ')}; revisa en Vercel → Settings → Environment Variables que esté marcada para Production y Preview, y vuelve a publicar)` : ''} se verán en todos tus dispositivos y llegarán los del agente.</p>
      )}
      {mode === 'cloud' && !['activo', 'no-soportado'].includes(notifyApi.push) && !pushBannerHidden && (
        <div className="po-banner po-banner-push">
          <span>🔔 <strong>Activa los avisos en este dispositivo</strong> para enterarte de cada pedido nuevo y de cada entrega, aunque la app esté cerrada.</span>
          {notifyApi.push === 'ios-instalar'
            ? <button className="po-btn po-btn-solid" onClick={() => { setAlertsOpen(true); notifyApi.markRead() }}>Ver cómo</button>
            : <button className="po-btn po-btn-solid" onClick={notifyApi.enablePush} disabled={notifyApi.push === 'activando'}>{notifyApi.push === 'activando' ? 'Activando…' : 'Activar'}</button>}
          <button className="po-link" onClick={() => setPushBannerHidden(true)}>Ahora no</button>
        </div>
      )}
      {mode === 'cloud' && store.localPending > 0 && (
        <div className="po-banner">
          <span>Tienes <strong>{store.localPending}</strong> pedido{store.localPending > 1 ? 's' : ''} guardado{store.localPending > 1 ? 's' : ''} solo en este equipo.</span>
          <button className="po-btn po-btn-solid" onClick={async () => showToast({ text: (await store.uploadLocal()) ? 'Pedidos subidos a la nube ✓' : 'No se pudieron subir, intenta de nuevo' })}>Subirlos a la nube</button>
          <button className="po-link" onClick={store.dismissLocal}>Ignorar</button>
        </div>
      )}

      <nav className="po-sections" aria-label="Secciones">
        {[['pedidos', 'Pedidos'], ['inventario', 'Inventario'], ['resenas', 'Reseñas'], ['revendedoras', 'Revendedores'], ['sistema', 'Sistema']].map(([k, l]) => (
          <button key={k} className={section === k ? 'on' : ''} aria-current={section === k ? 'page' : undefined} onClick={() => setSection(k)}>{l}{k === 'resenas' && porRevisar > 0 && <em>{porRevisar}</em>}{k === 'revendedoras' && solicitudes > 0 && <em>{solicitudes}</em>}</button>
        ))}
      </nav>

      {section === 'inventario' ? <Inventario api={inventario} cloud={mode === 'cloud'} /> : section === 'resenas' ? <Resenas api={resenas} productos={inventario.productos} cloud={mode === 'cloud'} /> : section === 'revendedoras' ? <Revendedoras api={revendedoras} orders={orders} cloud={mode === 'cloud'} /> : section === 'sistema' ? <Sistema api={sistema} productos={inventario.productos} orders={orders} cloud={mode === 'cloud'} /> : <>
      <section className="po-stats" aria-label="Resumen">
        <button className={`po-stat ${view === 'activos' && range === 'todas' ? 'on' : ''}`} onClick={() => { setView('activos'); setRange('todas') }}>
          <span>Por entregar</span><strong>{stats.pending}</strong>
        </button>
        <button className={`po-stat ${stats.dueToday ? 'warn' : ''}`} onClick={() => { setView('activos'); setRange('todas') }}>
          <span>Para hoy o atrasados</span><strong>{stats.dueToday}</strong>
        </button>
        <button className="po-stat" onClick={() => { setView('entregados'); setRange('hoy') }}>
          <span>Entregados hoy</span><strong>{stats.deliveredToday}</strong>
        </button>
        <div className="po-stat">
          <span>Ventas de hoy</span><strong>{formatQ(stats.salesToday)}</strong>
        </div>
      </section>

      <section className="po-quick po-show-sm">
        <button className="po-btn po-btn-solid" onClick={() => setEditing(emptyOrder('whatsapp'))}>+ Nuevo pedido</button>
        <button className="po-btn po-btn-ghost" onClick={() => setPasteOpen(true)}><WaIcon /> Pegar de WhatsApp</button>
      </section>

      <section className="po-toolbar">
        <div className="po-tabs" role="tablist">
          {[['activos', 'Por entregar'], ['entregados', 'Entregados'], ['cancelados', 'Cancelados'], ['todos', 'Todos']].map(([k, l]) => (
            <button key={k} role="tab" aria-selected={view === k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>
              {l}<em>{counts[k]}</em>
            </button>
          ))}
        </div>
        <div className="po-filters">
          <label className="po-search">
            <span aria-hidden="true">⌕</span>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar cliente, teléfono, perfume, código o #" type="search" />
          </label>
          <select value={channel} onChange={(e) => setChannel(e.target.value)} aria-label="Canal">
            <option value="todos">Todos los canales</option>
            <option value="web">Solo página web</option>
            <option value="whatsapp">Solo WhatsApp</option>
            <option value="tienda">Solo en tienda</option>
            <option value="agente">Solo agente IA</option>
            <option value="otro">Solo redes / llamada</option>
          </select>
          <select value={range} onChange={(e) => setRange(e.target.value)} aria-label="Fecha">
            <option value="todas">Cualquier fecha</option>
            <option value="hoy">Hoy</option>
            <option value="semana">Últimos 7 días</option>
            <option value="mes">Este mes</option>
          </select>
        </div>
      </section>

      <main className="po-list">
        {visible.length === 0 ? (
          <div className="po-empty">
            {orders.length === 0 ? (
              <>
                <h2>Aún no hay pedidos</h2>
                <p>Cuando te llegue un pedido por WhatsApp (del catálogo o escrito por el cliente), copia el mensaje y usa <strong>Pegar de WhatsApp</strong>: se llena solo. Para ventas en tienda, redes o llamadas usa <strong>Nuevo pedido</strong>.</p>
                <div className="po-empty-actions">
                  <button className="po-btn po-btn-solid" onClick={() => setPasteOpen(true)}><WaIcon /> Pegar de WhatsApp</button>
                  <button className="po-btn po-btn-ghost" onClick={() => setEditing(emptyOrder('tienda'))}>Venta en tienda</button>
                </div>
              </>
            ) : (
              <>
                <h2>{view === 'activos' ? '¡Todo entregado! 🎉' : 'Nada por aquí'}</h2>
                <p>No hay pedidos con estos filtros.</p>
              </>
            )}
          </div>
        ) : visible.map((o) => (
          <OrderCard key={o.id} order={o} factura={sistema.data?.facturas?.[o.id]} today={today} onEdit={() => setEditing(o)} onStatus={(s) => setStatus(o, s)} onTogglePaid={() => togglePaid(o)} />
        ))}
      </main>
      </>}

      {alertsOpen && <AlertsPanel api={notifyApi} onClose={() => setAlertsOpen(false)} install={install} />}
      {editing && <OrderForm productos={productos} initial={editing} onSave={saveOrder} onClose={() => setEditing(null)} onDelete={editing.id ? () => removeOrder(editing) : null} />}
      {pasteOpen && (
        <PasteModal
          productos={productos}
          onClose={() => setPasteOpen(false)}
          onParsed={(order) => {
            setPasteOpen(false)
            // Los pedidos del catálogo ya entran solos: si se pega uno que ya está, se abre ese
            const code = /WF-([A-HJ-NP-Z2-9]{8})/.exec(order.sourceText || '')?.[1]
            const existing = code && orders.find((o) => o.webCode === code)
            if (existing) showToast({ text: `Ese pedido ya entró solo: es el #${existing.number}` })
            setEditing(existing || order)
          }}
        />
      )}

      {toast && (
        <div className="po-toast" role="status">
          <span>{toast.text}</span>
          {toast.wa && <a className="po-toast-btn" href={toast.wa} target="_blank" rel="noopener noreferrer" onClick={() => setToast(null)}><WaIcon /> Avisar</a>}
          {toast.action && <button className="po-toast-btn" onClick={() => { toast.action.run(); setToast(null) }}>{toast.action.label}</button>}
        </div>
      )}
    </div>
  )
}

function OrderCard({ order, factura, today, onEdit, onStatus, onTogglePaid }) {
  const active = ACTIVE.includes(order.status)
  const late = active && order.dueDate && order.dueDate < today
  const total = orderTotal(order)
  const items = order.items.filter((i) => i.name)
  const nextIdx = STATUS_FLOW.indexOf(order.status) + 1
  const nextStep = active && nextIdx < STATUS_FLOW.length - 1 ? STATUS_FLOW[nextIdx] : null
  const hasPhone = !!waLink(order.customer.phone)

  return (
    <article className={`po-card st-${order.status} ${late ? 'is-late' : ''}`}>
      <header className="po-card-head">
        <div className="po-card-id">
          <span className="po-num">#{order.number}</span>
          <span className={`po-chip ch-${order.channel}`}><ChannelIcon channel={order.channel} size={12} /> {CHANNELS[order.channel]}</span>
          {order.ref && <span className="po-chip ch-ref" title="Código de quien lo recomendó">🤝 {order.ref}</span>}
          <span className={`po-status s-${order.status}`}>{STATUSES[order.status]?.short}</span>
          {late && <span className="po-status s-late">Atrasado</span>}
          {factura?.factura ? <span className="po-status s-entregado">{factura.factura}</span> : factura?.error && order.status === 'entregado' && <span className="po-status s-late" title={factura.error}>Sin factura</span>}
        </div>
        <button className="po-link" onClick={onEdit}>Editar</button>
      </header>

      <div className="po-card-body" onClick={onEdit}>
        <div className="po-customer">
          <strong>{order.customer.name || 'Cliente sin nombre'}</strong>
          {order.customer.phone && <span>{order.customer.phone}</span>}
        </div>
        <ul className="po-items">
          {items.length ? items.map((i, n) => (
            <li key={n}><b>{i.qty}×</b> {i.name}{i.variant && <small> · {i.variant}</small>}</li>
          )) : <li className="po-muted">Sin productos anotados</li>}
        </ul>
        <dl className="po-meta">
          <div><dt>{order.status === 'entregado' ? 'Entregado' : 'Entrega'}</dt><dd>{order.status === 'entregado' && order.deliveredAt ? `${formatDate(dayOf(order.deliveredAt))} ${formatTime(order.deliveredAt)}` : formatDate(order.dueDate) || '—'}</dd></div>
          <div><dt>Pedido</dt><dd>{formatDate(dayOf(order.createdAt))} {formatTime(order.createdAt)}</dd></div>
          <div><dt>Tipo</dt><dd>{DELIVERIES[order.delivery]}</dd></div>
          {order.delivery === 'envio' && (order.address || order.city) && <div className="po-meta-wide"><dt>Dirección</dt><dd>{[order.address, order.city].filter(Boolean).join(', ')}</dd></div>}
          {order.notes && <div className="po-meta-wide"><dt>Notas</dt><dd>{order.notes}</dd></div>}
        </dl>
      </div>

      <footer className="po-card-foot">
        <div className="po-money">
          <strong>{formatQ(total)}</strong>
          <button className={`po-paid ${order.paid ? 'on' : ''}`} onClick={onTogglePaid} title="Tocar para cambiar">
            {order.paid ? '✓ Pagado' : 'Sin pagar'}
          </button>
          <small>{order.payment}</small>
        </div>
        <div className="po-actions">
          {hasPhone && (
            <details className="po-wa">
              <summary className="po-btn po-btn-wa" aria-label="Escribir por WhatsApp"><WaIcon /></summary>
              <div className="po-wa-pop">
                <span>Mensaje a {order.customer.name?.split(' ')[0] || 'cliente'}</span>
                <a href={waLink(order.customer.phone, customerMessage(order, 'confirmar'))} target="_blank" rel="noopener noreferrer">Confirmar pedido</a>
                <a href={waLink(order.customer.phone, customerMessage(order, 'listo'))} target="_blank" rel="noopener noreferrer">{order.delivery === 'tienda' ? 'Listo para recoger' : 'Va en camino'}</a>
                <a href={waLink(order.customer.phone, customerMessage(order, 'entregado'))} target="_blank" rel="noopener noreferrer">Gracias, entregado</a>
                <a href={waLink(order.customer.phone)} target="_blank" rel="noopener noreferrer">Solo abrir el chat</a>
              </div>
            </details>
          )}
          {nextStep && <button className="po-btn po-btn-ghost" onClick={() => onStatus(nextStep)}>{STATUSES[nextStep].short}</button>}
          {active && <button className="po-btn po-btn-solid" onClick={() => onStatus('entregado')}>✓ Entregado</button>}
          {!active && <button className="po-btn po-btn-ghost" onClick={() => onStatus('pendiente')}>Reabrir</button>}
        </div>
      </footer>
    </article>
  )
}

function OrderForm({ productos, initial, onSave, onClose, onDelete }) {
  const [o, setO] = useState(() => structuredClone(initial))
  const [manualTotal, setManualTotal] = useState(typeof initial.total === 'number' && initial.total !== itemsTotal(initial.items))
  const [error, setError] = useState('')
  const isNew = !initial.id
  const byName = useMemo(() => new Map(productos.map((p) => [p.name.toLowerCase(), p])), [productos])

  useEffect(() => {
    document.body.classList.add('modal-open')
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => { document.body.classList.remove('modal-open'); window.removeEventListener('keydown', onKey) }
  }, [onClose])

  const set = (k, v) => setO((x) => ({ ...x, [k]: v }))
  const setCustomer = (k, v) => setO((x) => ({ ...x, customer: { ...x.customer, [k]: v } }))
  const setItem = (idx, patch) => setO((x) => ({ ...x, items: x.items.map((it, n) => (n === idx ? { ...it, ...patch } : it)) }))
  const addItem = () => setO((x) => ({ ...x, items: [...x.items, { name: '', variant: '', qty: 1, price: null }] }))
  const removeItem = (idx) => setO((x) => ({ ...x, items: x.items.length > 1 ? x.items.filter((_, n) => n !== idx) : [{ name: '', variant: '', qty: 1, price: null }] }))

  const setChannel = (channel) => setO((x) => ({
    ...x,
    channel,
    ...(isNew ? {
      delivery: channel === 'tienda' ? 'tienda' : x.delivery,
      status: channel === 'tienda' ? 'entregado' : 'pendiente',
      paid: channel === 'tienda' ? true : x.paid,
      payment: channel === 'tienda' && x.payment === 'Transferencia / depósito' ? 'Efectivo' : x.payment,
    } : {}),
  }))

  const computed = itemsTotal(o.items)
  const total = manualTotal && typeof o.total === 'number' ? o.total : computed

  const onName = (idx, name) => {
    const p = byName.get(name.trim().toLowerCase())
    const it = o.items[idx]
    if (p && !p.options.some((op) => op.size === it.variant)) {
      const first = p.options.find((op) => typeof op.price === 'number') || p.options[0]
      setItem(idx, { name, variant: first?.size || '', price: typeof first?.price === 'number' ? first.price : null })
    } else setItem(idx, { name })
  }
  const onVariant = (idx, variant) => {
    const p = byName.get(o.items[idx].name.trim().toLowerCase())
    const op = p?.options.find((x) => x.size === variant)
    setItem(idx, { variant, ...(op ? { price: typeof op.price === 'number' ? op.price : null } : {}) })
  }

  const submit = (e) => {
    e.preventDefault()
    if (!o.customer.name.trim() && o.channel === 'whatsapp') { setError('Escribe el nombre del cliente.'); return }
    const ref = normalizarRef(o.ref)
    if (o.ref?.trim() && !ref) { setError('Revisa el código de quien lo recomendó: debe ser como REV-001 o ANA25.'); return }
    if (!o.items.some((i) => i.name.trim())) { setError('Agrega al menos un producto.'); return }
    onSave({ ...o, ref, customer: { ...o.customer, name: o.customer.name.trim() || 'Cliente en tienda' }, total: manualTotal ? Number(o.total) || 0 : computed })
  }

  return (
    <div className="po-overlay" onClick={onClose}>
      <form className="po-sheet" onClick={(e) => e.stopPropagation()} onSubmit={submit} role="dialog" aria-label={isNew ? 'Nuevo pedido' : `Pedido #${o.number}`}>
        <header className="po-sheet-head">
          <h2>{isNew ? 'Nuevo pedido' : `Pedido #${o.number}`}</h2>
          <button type="button" className="po-icon-btn" onClick={onClose} aria-label="Cerrar">✕</button>
        </header>

        <div className="po-sheet-body">
          {o.parseNote && <p className="po-note">✨ {o.parseNote}</p>}
          <div className="po-seg" role="radiogroup" aria-label="Dónde se hizo el pedido">
            {Object.entries(CHANNELS).filter(([k]) => k !== 'web' || o.channel === 'web').map(([k, l]) => (
              <button type="button" key={k} role="radio" aria-checked={o.channel === k} className={o.channel === k ? 'on' : ''} onClick={() => setChannel(k)}>
                <ChannelIcon channel={k} /> {l}
              </button>
            ))}
          </div>

          <fieldset>
            <legend>Cliente</legend>
            <div className="po-grid2">
              <label>Nombre<input value={o.customer.name} onChange={(e) => setCustomer('name', e.target.value)} placeholder={o.channel === 'tienda' ? 'Opcional' : 'Ej. María López'} autoFocus={isNew} /></label>
              <label>Teléfono / WhatsApp<input value={o.customer.phone} onChange={(e) => setCustomer('phone', e.target.value)} inputMode="tel" placeholder="Ej. 5555 1234" /></label>
            </div>
            <label>¿Quién lo recomendó? (código)<input value={o.ref || ''} onChange={(e) => set('ref', e.target.value)} placeholder="Ej. REV-001. Vacío si llegó solo" /></label>
          </fieldset>

          <fieldset>
            <legend>¿Qué pidió?</legend>
            <datalist id="po-products">
              {productos.map((p) => <option key={p.id} value={p.name}>{p.brand || p.category}</option>)}
            </datalist>
            <div className="po-lines">
              {o.items.map((it, idx) => {
                const p = byName.get(it.name.trim().toLowerCase())
                return (
                  <div className="po-line" key={idx}>
                    <label className="po-line-name">Perfume
                      <input list="po-products" value={it.name} onChange={(e) => onName(idx, e.target.value)} placeholder="Escribe para buscar…" />
                    </label>
                    <label className="po-line-variant">Presentación
                      {p ? (
                        <select value={it.variant} onChange={(e) => onVariant(idx, e.target.value)}>
                          {!p.options.some((op) => op.size === it.variant) && <option value={it.variant}>{it.variant || 'Elegir…'}</option>}
                          {p.options.map((op) => <option key={op.size} value={op.size}>{op.size}{typeof op.price === 'number' ? ` · ${formatQ(op.price)}` : ''}</option>)}
                        </select>
                      ) : (
                        <input value={it.variant} onChange={(e) => setItem(idx, { variant: e.target.value })} placeholder="Ej. DECANTS 10ML" />
                      )}
                    </label>
                    <label className="po-line-qty">Cant.
                      <input type="number" min="1" value={it.qty} onChange={(e) => setItem(idx, { qty: e.target.value })} />
                    </label>
                    <label className="po-line-price">Precio c/u
                      <input type="number" min="0" step="any" value={it.price ?? ''} onChange={(e) => setItem(idx, { price: e.target.value === '' ? null : Number(e.target.value) })} placeholder="Q" />
                    </label>
                    <button type="button" className="po-line-del" onClick={() => removeItem(idx)} aria-label="Quitar producto">✕</button>
                  </div>
                )
              })}
            </div>
            <button type="button" className="po-link" onClick={addItem}>+ Agregar otro producto</button>
            <div className="po-total-row">
              <span>{itemsCount(o.items.filter((i) => i.name))} producto(s)</span>
              {manualTotal ? (
                <label className="po-total-input">Total Q
                  <input type="number" min="0" step="any" value={o.total ?? ''} onChange={(e) => set('total', e.target.value === '' ? null : Number(e.target.value))} />
                </label>
              ) : <strong>Total {formatQ(total)}</strong>}
              <button type="button" className="po-link" onClick={() => { setManualTotal((v) => !v); if (!manualTotal) set('total', computed) }}>
                {manualTotal ? 'Calcular solo' : 'Cambiar total (descuento/envío)'}
              </button>
            </div>
          </fieldset>

          <fieldset>
            <legend>Entrega y pago</legend>
            <div className="po-grid2">
              <label>Tipo de entrega
                <select value={o.delivery} onChange={(e) => set('delivery', e.target.value)}>
                  {Object.entries(DELIVERIES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </label>
              <label>Fecha de entrega
                <input type="date" value={o.dueDate || ''} onChange={(e) => set('dueDate', e.target.value)} />
              </label>
              {o.delivery === 'envio' && (
                <>
                  <label>Dirección<input value={o.address} onChange={(e) => set('address', e.target.value)} placeholder="Calle, zona, referencia" /></label>
                  <label>Municipio / Departamento<input value={o.city} onChange={(e) => set('city', e.target.value)} /></label>
                </>
              )}
              <label>Forma de pago
                <select value={o.payment} onChange={(e) => set('payment', e.target.value)}>
                  {[...new Set([...PAYMENTS, o.payment])].map((p) => <option key={p}>{p}</option>)}
                </select>
              </label>
              <label className="po-check"><input type="checkbox" checked={o.paid} onChange={(e) => set('paid', e.target.checked)} /> Ya pagó</label>
            </div>
          </fieldset>

          <fieldset>
            <legend>Estado</legend>
            <div className="po-seg po-seg-status">
              {Object.entries(STATUSES).map(([k, s]) => (
                <button type="button" key={k} className={`${o.status === k ? 'on' : ''} s-${k}`} onClick={() => set('status', k)}>{s.short}</button>
              ))}
            </div>
            <label>Notas<textarea rows={2} value={o.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Regalo, horario, comprobante recibido…" /></label>
          </fieldset>

          {o.sourceText && (
            <details className="po-source" open={!!o.parseNote && !o.items.some((i) => i.name)}>
              <summary>Mensaje original del cliente</summary>
              <pre>{o.sourceText}</pre>
            </details>
          )}

          {error && <p className="po-error" role="alert">{error}</p>}
        </div>

        <footer className="po-sheet-foot">
          {onDelete && <button type="button" className="po-link po-danger" onClick={onDelete}>Borrar</button>}
          <button type="button" className="po-btn po-btn-ghost" onClick={onClose}>Cancelar</button>
          <button type="submit" className="po-btn po-btn-solid">{isNew ? 'Guardar pedido' : 'Guardar cambios'}</button>
        </footer>
      </form>
    </div>
  )
}

function PasteModal({ productos, onClose, onParsed }) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    document.body.classList.add('modal-open')
    return () => document.body.classList.remove('modal-open')
  }, [])

  const pasteClipboard = async () => {
    try { setText(await navigator.clipboard.readText()); setError('') } catch { setError('Tu navegador no dejó leer el portapapeles: mantén presionado el cuadro y elige Pegar.') }
  }
  const read = () => {
    // Primero el formato del catálogo; si no, se lee como mensaje escrito por el cliente
    const fromCatalog = parseWhatsAppOrder(text)
    onParsed(fromCatalog ? { ...fromCatalog, sourceText: text.trim() } : parseFreeText(text, productos))
  }

  return (
    <div className="po-overlay" onClick={onClose}>
      <div className="po-sheet po-sheet-sm" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Pegar pedido de WhatsApp">
        <header className="po-sheet-head">
          <h2>Pegar pedido de WhatsApp</h2>
          <button type="button" className="po-icon-btn" onClick={onClose} aria-label="Cerrar">✕</button>
        </header>
        <div className="po-sheet-body">
          <p className="po-help">En WhatsApp mantén presionado el mensaje → <strong>Copiar</strong> (puedes seleccionar varios mensajes del cliente). Pégalo aquí: sirve el pedido del catálogo <strong>o cualquier mensaje escrito por el cliente</strong>, como <em>“quiero 2 decants de Khamrah y un Yara original”</em>. Después revisas y guardas.</p>
          <textarea className="po-paste" rows={10} value={text} onChange={(e) => { setText(e.target.value); setError('') }} placeholder={'Ej. hola, quiero 2 decants de Khamrah y un Yara original, me lo envían a zona 18'} autoFocus />
          {error && <p className="po-error" role="alert">{error}</p>}
        </div>
        <footer className="po-sheet-foot">
          <button type="button" className="po-btn po-btn-ghost" onClick={pasteClipboard}>Pegar del portapapeles</button>
          <button type="button" className="po-btn po-btn-solid" onClick={read} disabled={!text.trim()}>Leer pedido</button>
        </footer>
      </div>
    </div>
  )
}

function LoginScreen({ onLogin, error }) {
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault()
    if (!key.trim()) return
    setBusy(true)
    await onLogin(key)
    setBusy(false)
  }
  return (
    <div className="po-login">
      <form onSubmit={submit}>
        <img src="/logo-wf.png" alt="" />
        <h1>Pedidos</h1>
        <p>World Fragance</p>
        <label>Clave del negocio
          <input type="password" value={key} onChange={(e) => setKey(e.target.value)} autoFocus autoComplete="current-password" />
        </label>
        {error && <p className="po-error" role="alert">{error}</p>}
        <button className="po-btn po-btn-solid" disabled={busy || !key.trim()}>{busy ? 'Entrando…' : 'Entrar'}</button>
        <small>Solo se pide una vez en cada equipo.</small>
      </form>
    </div>
  )
}

function AlertsPanel({ api, onClose, install }) {
  const { settings, setSettings, log, clearLog } = api
  return (
    <div className="po-overlay po-overlay-side" onClick={onClose}>
      <aside className="po-sheet po-alerts" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Avisos">
        <header className="po-sheet-head">
          <h2>Avisos</h2>
          <button type="button" className="po-icon-btn" onClick={onClose} aria-label="Cerrar">✕</button>
        </header>
        <div className="po-sheet-body">
          <section className="po-alerts-setup">
            <PushSetup api={api} />
            <label>Recordarme los pedidos por entregar (con la app abierta)
              <select value={settings.reminderMin} onChange={(e) => setSettings({ reminderMin: Number(e.target.value), lastReminder: 0 })}>
                {Object.entries(REMINDER_OPTIONS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            <label className="po-check"><input type="checkbox" checked={settings.sound} onChange={(e) => setSettings({ sound: e.target.checked })} /> Sonido al llegar un pedido con la app abierta</label>
            {install.canInstall && <button className="po-btn po-btn-ghost" onClick={install.install}>⬇ Instalar app</button>}
            <p className="po-help">Cada mañana también llega un resumen con los pedidos por entregar.</p>
          </section>
          <section>
            <div className="po-alerts-title"><span>Recientes</span>{log.length > 0 && <button className="po-link" onClick={clearLog}>Borrar</button>}</div>
            {log.length === 0 ? <p className="po-help">Todavía no hay avisos.</p> : (
              <ul className="po-alerts-list">
                {log.map((a) => (
                  <li key={a.id} className={`k-${a.kind}`}>
                    <strong>{a.title}</strong>
                    <span>{a.body}</span>
                    <time>{formatDate(dayOf(a.at))} {formatTime(a.at)}</time>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </aside>
    </div>
  )
}

// Activar los avisos push en este dispositivo (teléfono o PC)
export function PushSetup({ api, compact = false }) {
  const { push, enablePush, disablePush, testPush } = api
  const [testMsg, setTestMsg] = useState('')
  const test = async () => {
    setTestMsg('Enviando…')
    setTestMsg((await testPush()) ? '✓ Enviado. Si no lo ves, revisa que el teléfono no esté en "No molestar".' : 'No se pudo enviar. Toca "Activar" otra vez.')
  }
  if (push === 'ios-instalar') {
    return (
      <div className="po-push">
        <strong>📱 En iPhone, primero agrega la app a tu pantalla de inicio:</strong>
        <ol>
          <li>Abre esta página en <b>Safari</b>.</li>
          <li>Toca <b>Compartir</b> (el cuadro con la flecha ⬆).</li>
          <li>Elige <b>“Agregar a pantalla de inicio”</b>.</li>
          <li>Abre la app <b>Pedidos WF</b> desde el ícono y activa los avisos ahí.</li>
        </ol>
      </div>
    )
  }
  if (push === 'no-soportado') return <p className="po-help">Este navegador no permite avisos. En Android y PC usa <b>Chrome</b> o <b>Edge</b>.</p>
  if (push === 'bloqueado') {
    return (
      <div className="po-push">
        <strong>Los avisos están bloqueados en este dispositivo.</strong>
        <span>Toca el candado 🔒 (o ⓘ) junto a la dirección de la página → <b>Notificaciones</b> → <b>Permitir</b>. Luego vuelve a tocar Activar.</span>
        <button className="po-btn po-btn-solid" onClick={enablePush}>Activar de nuevo</button>
      </div>
    )
  }
  if (push === 'activo') {
    return (
      <div className="po-push">
        <p className="po-ok">✓ Este dispositivo recibe avisos, aunque la app esté cerrada</p>
        {!compact && (
          <div className="po-alerts-row">
            <button className="po-btn po-btn-ghost" onClick={test}>Enviarme un aviso de prueba</button>
            <button className="po-link" onClick={disablePush}>Desactivar aquí</button>
          </div>
        )}
        {testMsg && <span className="po-help">{testMsg}</span>}
      </div>
    )
  }
  return (
    <div className="po-push">
      <button className="po-btn po-btn-solid" onClick={enablePush} disabled={push === 'activando'}>
        {push === 'activando' ? 'Activando…' : '🔔 Activar avisos en este dispositivo'}
      </button>
      {push === 'error' && <span className="po-error">No se pudo activar. Revisa tu internet e intenta otra vez.</span>}
      {!compact && <span className="po-help">Te llegará una notificación como las de cualquier app cada vez que entre un pedido o se marque uno como entregado, aunque la app esté cerrada. Actívalo en cada teléfono y PC que uses.</span>}
    </div>
  )
}
