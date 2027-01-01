// Service worker de la app de Pedidos: permite instalarla y abrirla al tocar un aviso
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

// Siempre va a la red (los pedidos deben estar al día); si no hay internet, muestra la última página guardada
const CACHE = 'wf-pedidos-v2'
self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET' || new URL(req.url).pathname.startsWith('/api/')) return
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('/pedidos/', copy)); return res })
        .catch(() => caches.match('/pedidos/')),
    )
  }
})

// Aviso push del servidor: llega aunque la app esté cerrada
self.addEventListener('push', (e) => {
  let d = {}
  try { d = e.data ? e.data.json() : {} } catch { d = { body: e.data && e.data.text() } }
  e.waitUntil((async () => {
    await self.registration.showNotification(d.title || 'Pedidos WF', {
      body: d.body || '',
      tag: d.tag,
      renotify: Boolean(d.tag),
      icon: '/icons/pedidos-192.png',
      badge: '/icons/pedidos-192.png',
      vibrate: [200, 100, 200],
      data: { url: d.url || '/pedidos/' },
    })
    // Si la app está abierta, que se actualice al momento
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    wins.forEach((w) => w.postMessage({ type: 'pedidos-actualizar' }))
  })())
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const win = wins.find((w) => new URL(w.url).pathname.startsWith('/pedidos'))
    const url = e.notification.data?.url || '/pedidos/'
    if (win) { win.postMessage({ type: 'pedidos-ir', url }); return win.focus() }
    return self.clients.openWindow(url)
  })())
})
