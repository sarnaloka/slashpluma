// Cambia este número en cada versión (construir/version.py lo hace a la vez que js/sobre.js)
const VERSION = 'pluma-1.1.0';
const FILES = ['./', './index.html', './manifest.json', './logo.svg', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './css/app.css', './css/temas.css', './js/nucleo.js', './js/interfaz.js', './js/editor.js', './js/paginas.js', './js/insertar.js', './js/buscar.js', './js/formatos.js', './js/archivo.js', './js/imprimir.js', './js/sobre.js', './js/arranque.js', './vendor/prosemirror.js', './vendor/jszip.min.js', './vendor/paged.min.js', './vendor/fuentes/fuentes.css', './vendor/fuentes/figtree-latin-400-normal.woff2', './vendor/fuentes/figtree-latin-ext-400-normal.woff2', './vendor/fuentes/figtree-latin-500-normal.woff2', './vendor/fuentes/figtree-latin-ext-500-normal.woff2', './vendor/fuentes/figtree-latin-600-normal.woff2', './vendor/fuentes/figtree-latin-ext-600-normal.woff2', './vendor/fuentes/geist-mono-latin-400-normal.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Primero la red (para coger versiones nuevas); sin conexión, la copia guardada
  e.respondWith(fetch(e.request).then(r => { if (r.ok){ const c = r.clone(); caches.open(VERSION).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html'))));
});
