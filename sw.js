const CACHE_NAME = 'my-daily-closet-shell-v21';
const SHELL_URLS = ['./', './index.html', './styles.css?v=19', './studio.js?v=19', './extras.js?v=19', './sync.js?v=19', './app.js?v=19', './manifest.webmanifest', './fonts/inter-latin-400-normal.woff2', './fonts/inter-latin-600-normal.woff2', './fonts/instrument-serif-latin-400-normal.woff2', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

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
            .then((keys) => Promise.all(keys.filter((k) => k.startsWith('my-daily-closet-shell') && k !== CACHE_NAME).map((k) => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (e) => {
    if (e.request.method !== 'GET') return;
    // Solo i file dell'app: modelli (40 MB), runtime e richieste ad altri siti passano diretti,
    // senza essere copiati nella cache (su iPhone esauriva memoria e spazio).
    const url = new URL(e.request.url);
    if (url.origin !== self.location.origin || /\/(models|ort)\//.test(url.pathname) || /\.(onnx|wasm)$/.test(url.pathname)) return;

    // Navigazione: rete prima (per vedere subito gli aggiornamenti quando online),
    // cache come fallback solo se offline. Il cache-first usato in precedenza
    // mostrava sempre la shell salvata, anche a distanza di settimane da un deploy.
    const isNavigation = e.request.mode === 'navigate' || e.request.destination === 'document';
    if (isNavigation){
        e.respondWith(
            fetch(e.request)
                .then((res) => {
                    const copy = res.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
                    return res;
                })
                .catch(() => caches.match('./index.html'))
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
