// L'application et la liste des arrêts s'ouvrent sans réseau.
// Les horaires (/api/) ne sont jamais mis en cache ici : un vieux temps d'attente est pire que rien.
const CACHE = 'quai-1'

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/', '/data/reseau.json'])).then(() => self.skipWaiting()))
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
  if (e.request.mode === 'navigate' && url.pathname === '/') {
    e.respondWith(fetch(e.request).then((r) => store('/', r)).catch(() => caches.match('/')))
  } else if (url.pathname.startsWith('/assets/')) {
    e.respondWith(caches.match(e.request).then((hit) => hit ?? fetch(e.request).then((r) => store(e.request, r))))
  } else if (url.pathname.startsWith('/data/')) {
    const fresh = fetch(e.request).then((r) => store(e.request, r))
    e.waitUntil(fresh.catch(() => {}))
    e.respondWith(caches.match(e.request).then((hit) => hit ?? fresh))
  }
})
