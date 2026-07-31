const CACHE_NAME = 'my-daily-closet-shell-v2';
const SHELL_URLS = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './apple-touch-icon.png'];

self.addEventListener('install', (e) => {
    e.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll(SHELL_URLS))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (e) => {
    if (e.request.method !== 'GET') return;

    const isNavigation = e.request.mode === 'navigate' || e.request.destination === 'document';
    if (isNavigation){
        e.respondWith(
            caches.match('./index.html').then((cached) => cached || fetch(e.request))
        );
        return;
    }

    e.respondWith(
        fetch(e.request)
            .then((res) => {
                const copy = res.clone();
                caches.open(CACHE_NAME).then((cache) => cache.put(e.request, copy));
                return res;
            })
            .catch(() => caches.match(e.request))
    );
});
