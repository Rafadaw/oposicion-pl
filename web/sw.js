// Service worker: guarda la app para que funcione sin conexión.
// Al cambiar cualquier archivo, sube VERSION para que los dispositivos descarguen la nueva.
const VERSION = 'v1-2026-12-14';
const ARCHIVOS = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/db.js', 'js/util.js', 'js/datos.js', 'js/temario.js', 'js/pruebas.js', 'js/preguntas.js',
  'js/pantallas/hoy.js', 'js/pantallas/fisico.js', 'js/pantallas/teoria.js', 'js/pantallas/calendario.js',
  'js/pantallas/tests.js', 'js/pantallas/ajustes.js',
  'icons/icon.svg', 'ejemplos/preguntas-ejemplo.csv', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-512-maskable.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Primero la red (para recibir cambios), y si no hay conexión, lo guardado.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then(r => {
      const copia = r.clone();
      caches.open(VERSION).then(c => c.put(e.request, copia));
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
  );
});
