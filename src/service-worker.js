const prefix = 'fit-pareja-shell-'
const version = prefix + '__VERSION__'
const scope = self.registration.scope
const index = new URL('index.html', scope).href
const staticUrls = new Set(__PRECACHE__.map(path => new URL(path, scope).href))

self.addEventListener('install', event => {
  event.waitUntil(caches.open(version)
    .then(cache => cache.addAll([...staticUrls].map(url => new Request(url, { cache: 'reload' }))))
    .then(() => self.skipWaiting()))
})

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith(prefix) && key !== version).map(key => caches.delete(key))))
    .then(() => self.clients.claim()))
})

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (request.mode === 'navigate' && (url.href.split('?')[0] === scope || url.href.split('?')[0] === index)) {
    event.respondWith(fetch(request).catch(async () => {
      const cache = await caches.open(version)
      return (await cache.match(index, { ignoreVary: true })) ?? Response.error()
    }))
  } else if (staticUrls.has(url.href)) {
    event.respondWith(caches.open(version).then(async cache => (await cache.match(url.href, { ignoreVary: true })) ?? fetch(request)))
  }
})
