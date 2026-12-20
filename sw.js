// ==============================================
// Service Worker - Caching & Offline Fallback
// Network-first strategy
// ==============================================

const CACHE_VERSION = '2.6';
const CACHE_NAME = `site-v${CACHE_VERSION}`;

const PRECACHE_ASSETS = [
    './',
    './index.html',
    './contact.html',
    './src/css/styles-base.css',
    './src/css/styles-desktop.css',
    './src/css/styles-mobile.css',
    './src/js/shared.js',
    './src/js/theme-picker.js',
    './src/js/script.js',
    './src/js/contact.js',
    './src/js/thankyou.js',
    './images/icons.svg',
    './offline.html'
];

self.addEventListener('install', (event) => {
    console.log('[SW] Installing v' + CACHE_VERSION);
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => {
                return Promise.allSettled(
                    PRECACHE_ASSETS.map(asset =>
                        cache.add(asset).catch(err =>
                            console.warn(`[SW] Failed to pre-cache: ${asset}`, err)
                        )
                    )
                );
            })
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    console.log('[SW] Activating v' + CACHE_VERSION);
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(
                keys.filter(key => key !== CACHE_NAME)
                    .map(key => {
                        console.log('[SW] Removing old cache:', key);
                        return caches.delete(key);
                    })
            ))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;
    // Leave third-party requests (Web3Forms, hCaptcha) to the browser.
    if (new URL(request.url).origin !== self.location.origin) return;

    event.respondWith(
        fetch(request)
            .then(response => {
                // Only full 200 responses: cache.put() rejects partial (206) ones.
                if (response.status === 200) {
                    const clone = response.clone();
                    caches.open(CACHE_NAME).then(cache => cache.put(request, clone));
                }
                return response;
            })
            .catch(() => {
                return caches.match(request).then(cached => {
                    if (cached) return cached;
                    if (request.mode === 'navigate') {
                        return caches.match('./offline.html')
                            .then(offline => offline || Response.error());
                    }
                    // respondWith() needs a Response; undefined throws.
                    return Response.error();
                });
            })
    );
});