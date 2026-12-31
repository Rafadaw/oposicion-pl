// Los temas leídos en voz alta: qué hay grabado, qué suena, por dónde va cada tema y las descargas para oírlos sin conexión.
// Los graba GitHub (robot/graba.py) y están junto a la app, en audio/. Aquí hay un solo reproductor para toda la app: por eso sigue
// sonando al cambiar de pantalla. Lo que se ve está en pantallas/escuchar.js.
import { avisar, cuantos } from './util.js';
import { TEMAS } from './temario.js';

// La app del PC no lleva los audios: si no están junto a ella, se piden a la web publicada
const SITIOS = ['audio/', 'https://rafadaw.github.io/oposicion-pl/audio/'];
const CADA = 60 * 60e3;      // la lista de lo grabado se vuelve a mirar, como mucho, cada hora
export const VELOCIDADES = [1, 1.25, 1.5, 1.75];

const audio = new Audio();
audio.preload = 'none';
let sitio = '', grabados = null;      // { n: { archivo, huella, segundos, bytes, apartados: [[segundo, título]…] } }
let actual = null;                    // tema puesto en el reproductor
let desde = 0;                        // por dónde tiene que empezar en cuanto se sepa cuánto dura
let arranque = 0;                     // cuándo se ha puesto en marcha
const bajados = new Map();            // n → { huella, blob }
const bajando = new Map();            // n → parte descargada (0 a 1)
let cancelar = null;                  // para parar las descargas (null: no hay ninguna)

// ---------- Por dónde va cada tema (es de cada aparato, como lo que se deja a medias) ----------
const CLAVE = 'escucha';      // { v: velocidad, sigue: si al acabar pasa al siguiente, n: el último, temas: { n: { t, fin } } }
const VACIA = { v: 1, sigue: true, n: null, temas: {} };
let nota = VACIA;
const leer = () => { try { return { ...structuredClone(VACIA), ...JSON.parse(localStorage.getItem(CLAVE)) }; } catch { return nota; } };
nota = leer();
// Siempre sobre lo último guardado, por si hay otra ventana de la app
function apuntar(fn) { nota = leer(); fn(nota); try { localStorage.setItem(CLAVE, JSON.stringify(nota)); } catch { /* sin sitio: vale hasta que se cierre la app */ } }
window.addEventListener('storage', e => { if (e.key === CLAVE) { nota = leer(); cambia(); } });

// ---------- Avisar a lo que se ve ----------
const oyentes = new Set();
// Llama a fn ahora y cada vez que cambie algo, mientras el elemento siga en la página. Con segundos: true, también mientras suena
export function alCambiar(el, fn, { segundos = false } = {}) { oyentes.add({ el, fn, segundos }); fn(); }
function cambia(soloSegundos = false) {
  for (const o of oyentes) {
    if (!o.el.isConnected) oyentes.delete(o);
    else if (o.segundos || !soloSegundos) o.fn();
  }
}

// ---------- Lo descargado: en una base de datos aparte, para que no lo borre nadie al actualizar la app ----------
let base = null;
const abrir = () => base ??= new Promise((ok, mal) => {
  const p = indexedDB.open('oposicion-pl-audio', 1);
  p.onupgradeneeded = () => p.result.createObjectStore('guardado');
  p.onsuccess = () => ok(p.result);
  p.onerror = () => { base = null; mal(p.error); };
});
async function guardado(modo, fn) {
  const tx = (await abrir()).transaction('guardado', modo), r = fn(tx.objectStore('guardado'));
  return new Promise((ok, mal) => { tx.oncomplete = () => ok(r?.result); tx.onabort = tx.onerror = () => mal(tx.error || r?.error); });
}

// ---------- Qué hay grabado ----------
let mirado = 0, enMarcha = null, leido = null;
// Lo que ya hay guardado en el aparato, sin esperar a la conexión
export function preparado() {
  return leido ??= (async () => {
    try {
      await guardado('readonly', s => {
        s.openCursor().onsuccess = e => {
          const c = e.target.result;
          if (!c) return;
          if (c.key === 'lista') ({ sitio, grabados } = c.value); else bajados.set(c.key, c.value);
          c.continue();
        };
      });
    } catch { /* este navegador no deja guardar: se podrá oír con conexión */ }
  })();
}
// La primera vez espera a tener la lista; después usa la guardada y la refresca por detrás. Sin lista (sin conexión), null
export async function listo() {
  await preparado();
  if (Date.now() - mirado > CADA) refrescar();
  if (!grabados) await enMarcha;
  return grabados;
}
const esLista = d => d && typeof d === 'object' && Object.values(d).every(x => x.archivo && x.segundos > 0 && Array.isArray(x.apartados));
function refrescar() {
  return enMarcha ??= (async () => {
    for (const s of SITIOS) {
      try {
        const r = await fetch(s + 'indice.json', { cache: 'no-cache', signal: AbortSignal.timeout?.(10e3) });
        const d = r.ok ? await r.json() : null;
        if (!esLista(d)) continue;
        sitio = s; grabados = d; mirado = Date.now();
        guardado('readwrite', x => x.put({ sitio, grabados }, 'lista')).catch(() => {});
        cambia();
        return;
      } catch { /* sin conexión, o ahí no están: se prueba el siguiente */ }
    }
  })().finally(() => { enMarcha = null; });
}

// ---------- Cómo está cada tema ----------
export const temas = () => grabados;
export const nombreDe = n => TEMAS[n - 1].corto;
export function comoVa(n) {
  const d = grabados?.[n];
  if (!d) return null;
  const a = nota.temas[n] || {}, t = n === actual ? donde() : a.t || 0;
  return { n, ...d, t, empezado: t > 5, fin: !!a.fin, puesto: n === actual, suena: n === actual && !audio.paused, cargando: n === actual && !audio.paused && audio.readyState < 3, bajado: bajados.has(n), antiguo: bajados.has(n) && bajados.get(n).huella !== d.huella, bajando: bajando.get(n) };
}
export const puesto = () => actual && comoVa(actual);
// El último que se dejó a medias; si no hay, el siguiente al último que se acabó
export function porDonde() {
  if (!grabados) return null;
  const v = comoVa(nota.n);
  return v && !(v.fin && !v.empezado) ? v : comoVa(siguiente(nota.n || 0) || Number(Object.keys(grabados)[0]));
}
const siguiente = n => Object.keys(grabados || {}).map(Number).find(x => x > n);
export const apartadoDe = (d, t) => Math.max(0, d.apartados.findLastIndex(a => a[0] <= t + 0.3));
export const velocidad = () => nota.v;
export const sigueSolo = () => nota.sigue;
// Minutos que cuesta oír esos segundos, a la velocidad elegida
export const minutos = s => `${Math.max(1, Math.round(s / nota.v / 60))} min`;
export const megas = bytes => `${Math.round(bytes / 1e6)} MB`;

// ---------- Reproductor ----------
const donde = () => desde || audio.currentTime || 0;
function anotar(fin) {
  if (!actual) return;
  const n = actual, t = fin ? 0 : Math.round(donde());
  apuntar(x => { x.n = n; x.temas[n] = { t, ...(fin || x.temas[n]?.fin ? { fin: 1 } : {}) }; });
}
// Al seguir otro día, dos segundos antes: se coge el hilo
const inicio = v => v.empezado ? Math.max(0, v.t - 2) : 0;
let direccion = '';      // la del archivo descargado que está puesto
function cargar(n, t, deLaRed = false) {
  URL.revokeObjectURL(direccion);
  direccion = !deLaRed && bajados.has(n) ? URL.createObjectURL(bajados.get(n).blob) : '';
  actual = n; desde = t;
  audio.src = direccion || `${sitio}${grabados[n].archivo}?v=${grabados[n].huella}`;
  audio.defaultPlaybackRate = audio.playbackRate = nota.v;
}
function tocar() {
  if (!actual) return;
  if (!audio.getAttribute('src')) cargar(actual, donde());      // la última vez no se pudo
  arranque = Date.now();
  audio.play().catch(e => { if (e.name === 'NotAllowedError') cambia(); });      // si no carga, lo cuenta el aviso de error
  mandos(); cambia();
}
export function poner(n, t = null) {
  const v = comoVa(n);
  if (!v) return;
  if (!v.bajado && navigator.onLine === false) { avisar('Sin conexión solo se oyen los temas descargados'); return; }
  if (!v.puesto) { anotar(); cargar(n, t ?? inicio(v)); }
  else if (t != null) ir(t);
  tocar();
}
export function alternar() { if (audio.paused) tocar(); else audio.pause(); }
export function ir(t) {
  if (!actual) return;
  t = Math.min(grabados[actual].segundos - 1, Math.max(0, t));
  if (audio.readyState) { desde = 0; audio.currentTime = t; } else desde = t;
  cambia();
}
export const saltar = s => ir(donde() + s);
export function ponerVelocidad(v) { apuntar(x => { x.v = v; }); audio.defaultPlaybackRate = audio.playbackRate = v; mandos(); cambia(); }
export const ponerSigue = si => apuntar(x => { x.sigue = si; });
export function quitar() {
  if (!actual) return;
  anotar(); actual = null; desde = 0;
  audio.pause(); audio.removeAttribute('src'); audio.load();
  URL.revokeObjectURL(direccion); direccion = '';
  if (navigator.mediaSession) { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; }
  cambia();
}

audio.addEventListener('loadedmetadata', () => { if (desde) { audio.currentTime = desde; desde = 0; } mandos(); });
let anotado = 0, tramo = 0;
audio.addEventListener('timeupdate', () => {
  if (Date.now() - anotado > 5000) { anotado = Date.now(); anotar(); mandos(); }
  const t = Math.floor(audio.currentTime / 20);      // los minutos que quedan se repasan cada 20 segundos
  cambia(t === tramo); tramo = t;
});
audio.addEventListener('seeked', () => { mandos(); cambia(true); });
for (const x of ['play', 'waiting', 'playing']) audio.addEventListener(x, () => cambia());
audio.addEventListener('pause', () => { if (!audio.ended) anotar(); mandos(); cambia(); });
audio.addEventListener('ended', () => {
  anotar(true);
  const n = nota.sigue && siguiente(actual);
  if (n && (bajados.has(n) || navigator.onLine !== false)) { cargar(n, inicio(comoVa(n))); tocar(); return; }
  desde = 0; audio.currentTime = 0;
  cambia();
});
audio.addEventListener('error', () => {
  if (!actual || !audio.getAttribute('src')) return;
  const t = donde();
  if (direccion && navigator.onLine !== false) { cargar(actual, t, true); tocar(); return; }      // la copia descargada no va: se oye por internet
  desde = t; mirado = 0;
  avisar(!direccion && navigator.onLine === false ? 'Se ha ido la conexión. Descarga los temas para oírlos sin ella' : 'No se ha podido cargar el audio. Prueba otra vez en un momento');
  audio.pause(); audio.removeAttribute('src'); audio.load();      // si no, seguiría contando como que suena
  refrescar();
  mandos(); cambia();
});
// Al salir de la app o cambiar a otra, que quede apuntado por dónde iba
window.addEventListener('pagehide', () => anotar());
document.addEventListener('visibilitychange', () => anotar());

// ---------- Mandos de la pantalla bloqueada, los auriculares y el coche ----------
function mandos() {
  const m = navigator.mediaSession, d = grabados?.[actual];
  if (!m || !d) return;
  const titulo = `Tema ${actual}: ${nombreDe(actual)}`, parte = d.apartados[apartadoDe(d, donde())]?.[1] || '';
  if (m.metadata?.title !== titulo || m.metadata?.artist !== parte) {
    m.metadata = new MediaMetadata({ title: titulo, artist: parte, album: 'Oposición PL', artwork: [192, 512].map(x => ({ src: `icons/icon-${x}.png`, sizes: `${x}x${x}`, type: 'image/png' })) });
  }
  m.playbackState = audio.paused ? 'paused' : 'playing';
  try { m.setPositionState?.({ duration: d.segundos, playbackRate: nota.v, position: Math.min(donde(), d.segundos) }); } catch { /* aún no lo sabe */ }
}
for (const [cual, fn] of Object.entries({
  play: () => tocar(),
  // Algunos programas del PC mandan una pausa en cuanto ven empezar un sonido: la del primer segundo no la ha dado nadie
  pause: () => { if (Date.now() - arranque > 1200) audio.pause(); },
  seekbackward: () => saltar(-15), seekforward: () => saltar(15), seekto: d => ir(d.seekTime), stop: () => quitar(),
})) try { navigator.mediaSession?.setActionHandler(cual, fn); } catch { /* ese mando no lo hay aquí */ }

// ---------- Descargas ----------
export const pendientes = () => Object.keys(grabados || {}).map(Number).filter(n => !bajados.has(n) || bajados.get(n).huella !== grabados[n].huella);
export const cuantosBajados = () => [...bajados.keys()].filter(n => grabados?.[n]).length;
export const ocupan = () => [...bajados.values()].reduce((s, x) => s + x.blob.size, 0);
export const bajandoAlgo = () => bajando.size > 0;
export const pararDescargas = () => cancelar?.abort();

// Uno detrás de otro. Lo que ya ha llegado entero se queda, aunque falle el siguiente o se paren
const cola = [];
export async function bajar(cuales) {
  cuales = cuales.filter(n => !bajando.has(n));
  cola.push(...cuales); cuales.forEach(n => bajando.set(n, 0)); cambia();
  if (cancelar) return;      // ya hay una descarga en marcha: se ponen a la cola
  cancelar = new AbortController();
  navigator.storage?.persist?.().catch(() => {});      // que el navegador no los borre por su cuenta si falta sitio
  let hechos = 0, fallo = '';
  for (let n; (n = cola.shift());) {
    try { await bajarUno(n, cancelar.signal); hechos++; } catch (e) {
      fallo = e.name === 'AbortError' ? 'Descarga parada' : e.name === 'QuotaExceededError' ? 'No queda sitio en este aparato' : 'Se ha cortado la descarga';
      break;
    }
  }
  cancelar = null; bajando.clear(); cola.length = 0;
  if (fallo) avisar(hechos ? `${fallo}. ${cuantos(hechos, 'tema descargado', 'temas descargados')}` : fallo);
  else avisar(hechos === 1 ? 'Tema descargado' : `${hechos} temas descargados`);
  cambia();
}
async function bajarUno(n, signal) {
  const d = grabados[n], r = await fetch(`${sitio}${d.archivo}?v=${d.huella}`, { cache: 'no-store', signal });
  if (!r.ok) throw new Error(r.status);
  const trozos = [], lector = r.body.getReader();
  let van = 0, dicho = 0;
  for (let x; !(x = await lector.read()).done;) {
    trozos.push(x.value); van += x.value.length;
    bajando.set(n, Math.min(1, van / d.bytes));
    if (Date.now() - dicho > 300) { dicho = Date.now(); cambia(); }
  }
  if (van !== d.bytes) { mirado = 0; refrescar(); throw new Error('Ha cambiado o ha llegado a medias'); }
  const x = { huella: d.huella, blob: new Blob(trozos, { type: 'audio/mpeg' }) };
  await guardado('readwrite', s => s.put(x, n));
  bajados.set(n, x); bajando.delete(n); cambia();
}
export async function borrarBajados(cuales = [...bajados.keys()]) {
  await guardado('readwrite', s => cuales.forEach(n => s.delete(n)));
  cuales.forEach(n => bajados.delete(n));
  cambia();
}
// «Borrar todos los datos» (Ajustes)
export async function olvidarTodo() {
  quitar(); pararDescargas();
  localStorage.removeItem(CLAVE); nota = leer();
  await borrarBajados();
}
