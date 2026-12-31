// Service worker: guarda la app para que funcione sin conexión.
// Al cambiar cualquier archivo, sube VERSION para que los dispositivos descarguen la nueva.
const VERSION = 'v23-2026-12-31';
const ARCHIVOS = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/db.js', 'js/util.js', 'js/datos.js', 'js/temario.js', 'js/pruebas.js', 'js/preguntas.js',
  'js/pantallas/hoy.js', 'js/pantallas/fisico.js', 'js/pantallas/teoria.js', 'js/pantallas/calendario.js',
  'js/pantallas/tests.js', 'js/pantallas/ajustes.js', 'js/pantallas/entreno.js', 'js/pantallas/asistente.js',
  'js/pantallas/estadisticas.js', 'js/pantallas/importar.js', 'js/pantallas/historial.js', 'js/pantallas/pdf.js', 'js/pantallas/simfisico.js', 'js/pantallas/practicos.js', 'js/practicos.js', 'js/sincro.js', 'js/ics.js', 'js/salud.js', 'js/pantallas/salud.js', 'contenido/alimentos.json', 'js/pantallas/convocatorias.js', 'js/pantallas/portadas.js', 'js/pantallas/noticias.js', 'js/novedades.js', 'js/actualizar.js', 'js/pantallas/cambios.js', 'js/cambios.js', 'js/escuchar.js', 'js/pantallas/escuchar.js', 'contenido/cambios.json', 'js/a2.js', 'js/a2-circuito.js', 'js/pantallas/a2.js', 'contenido/a2-preguntas.json', 'js/iconos.js', 'contenido/convocatorias.json', 'contenido/preguntas.json', 'contenido/supuestos.json', 'contenido/valenciano.json', 'js/ejercicios.js', 'js/reloj.js', 'js/markdown.js', 'js/planificacion.js', 'js/vista.js', 'js/graficas.js', 'js/analisis.js', 'fuentes/nunito.woff2',
  'icons/icon.svg', 'ejemplos/preguntas-ejemplo.csv', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-512-maskable.png',
  ...Array.from({ length: 40 }, (_, i) => `contenido/tema-${String(i + 1).padStart(2, '0')}.md`),
  ...[1, 2, 3, 4, 5, 6, 7, 'circulacion', 'papeles'].map(x => `contenido/a2-${x}.md`),
];

self.addEventListener('install', e => {
  // no-cache: que no entre en la versión nueva una copia vieja de las que guarda el navegador
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ARCHIVOS.map(u => new Request(u, { cache: 'no-cache' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  // Solo las versiones anteriores de esta app: en la misma dirección puede haber otras webs con lo suyo
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && /^v\d+-\d{4}-\d\d-\d\d/.test(k)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// «Compartir con → Oposición PL» (Android): guarda el archivo y abre la pantalla de importar
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method === 'POST' && url.pathname.endsWith('/compartir')) {
    e.respondWith((async () => {
      const datos = await e.request.formData();
      const f = datos.get('archivo');
      if (f && f.size) {
        const c = await caches.open('compartido');
        await c.put('archivo', new Response(f, { headers: { 'X-Nombre': encodeURIComponent(f.name || 'entreno.fit') } }));
      }
      return Response.redirect('./#importar/compartido', 303);
    })());
  }
});

// Primero la red (para recibir cambios), y si no hay conexión o el servidor da un error, lo guardado.
// cache: 'no-cache' pregunta siempre al servidor (GitHub Pages deja que el navegador guarde 10 minutos
// los archivos y, sin esto, tras publicar se mezclaban pantallas viejas y nuevas).
// Si al abrir la app la red no contesta en 4 segundos, esa ventana sale entera de lo guardado: ni se espera otra vez por cada archivo
// ni se mezclan los de dos versiones. Con la app ya abierta, los textos (contenido/) también tienen ese límite.
const ESPERA = 4000;
const conLoGuardado = new Set();      // ventanas que se han abierto así
async function servir(e) {
  const abre = e.request.mode === 'navigate', conLimite = abre || e.request.url.includes('/contenido/');
  const guardado = async () => await caches.match(e.request, { ignoreSearch: true }) || (abre ? caches.match('index.html') : undefined);
  if (!abre && conLoGuardado.has(e.clientId)) { const g = await guardado(); if (g) return g; }
  const red = fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copia = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copia)); }      // un error no se guarda nunca
    return r;
  });
  const r = await Promise.race(conLimite ? [red, new Promise(ok => setTimeout(ok, ESPERA))] : [red]).catch(() => null);
  if (r?.ok) return r;
  const g = await guardado();
  if (g && abre) conLoGuardado.add(e.resultingClientId);
  red.catch(() => {});
  return g || r || red;
}
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.includes('/audio/')) return;      // los temas grabados van directos: se piden a trozos y son muchos megas (js/escuchar.js)
  if (/\/(novedades\.json|sw\.js)$/.test(url.pathname)) return;      // para saber si hay algo nuevo hay que preguntar de verdad: sin conexión no vale lo guardado
  e.respondWith(servir(e));
});
