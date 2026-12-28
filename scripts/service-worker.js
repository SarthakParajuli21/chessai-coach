// Template for sw.js. The build fills in the version and the list of files (see offline.ts).
const files = ['__FILES__']
// Other apps can share this address on GitHub Pages, so the cache name includes the folder.
const prefix = `chessai-coach ${self.registration.scope} `
const cacheName = `${prefix}__VERSION__`

self.addEventListener('install', (event) => {
  // Past the browser's own cache, which may still hold files from the previous build.
  const requests = files.map((file) => new Request(file, { cache: 'reload' }))
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(requests)))
  // A new version waits until every tab is closed. Open tabs still need the files they started with.
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith(prefix) && name !== cacheName)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return
  // Servers often send "Vary: Origin", which would hide a stored script from the page's own request.
  const options = { ignoreSearch: true, ignoreVary: true }
  event.respondWith(
    caches
      .open(cacheName)
      .then(async (cache) => {
        const stored = await cache.match(request, options)
        // The app's own address isn't a file name. Other pages, such as the licenses, are.
        return stored ?? (request.mode === 'navigate' ? cache.match('index.html') : undefined)
      })
      .then((stored) => {
        if (!stored) return fetch(request)
        // A stored response remembers its own address, which has no hash. A worker started from it
        // would lose the hash that tells Stockfish where its WASM file is. A copy has no address.
        return new Response(stored.body, stored)
      }),
  )
})
