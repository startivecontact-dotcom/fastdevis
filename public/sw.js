// L'application s'ouvre sans réseau. Les données (/api/) ne passent jamais par ce cache.
const CACHE = 'startive-1'

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/', '/logo.svg', '/icone.svg'])).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})
const store = async (key, res) => {
  if (res.ok) await (await caches.open(CACHE)).put(key, res.clone())
  return res
}
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return
  if (e.request.mode === 'navigate') {
    if (url.pathname === '/') e.respondWith(fetch(e.request).then((r) => store('/', r)).catch(() => caches.match('/')))
  } else if (url.pathname.startsWith('/assets/') || url.pathname.endsWith('.svg')) {
    e.respondWith(caches.match(e.request).then((hit) => hit ?? fetch(e.request).then((r) => store(e.request, r))))
  }
})

self.addEventListener('push', (e) => {
  const d = e.data?.json() ?? {}
  e.waitUntil(self.registration.showNotification(d.title ?? 'Startive', { body: d.body, icon: '/icone-192.png', badge: '/icone-192.png', tag: d.url, renotify: !!d.url, data: { url: d.url ?? '/#/' } }))
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = new URL(e.notification.data.url, location.origin).href
  e.waitUntil(
    self.clients.matchAll({ type: 'window' }).then(async (l) => {
      if (!l[0]) return self.clients.openWindow(url)
      await l[0].focus()
      return l[0].navigate(url)
    }),
  )
})
