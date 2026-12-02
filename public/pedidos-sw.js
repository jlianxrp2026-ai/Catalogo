// Service worker de la app de Pedidos: permite instalarla y abrirla al tocar un aviso
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

// Siempre va a la red (los pedidos deben estar al día); si no hay internet, muestra la última página guardada
const CACHE = 'wf-pedidos-v1'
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

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const win = wins.find((w) => new URL(w.url).pathname.startsWith('/pedidos'))
    if (win) return win.focus()
    return self.clients.openWindow('/pedidos/')
  })())
})
