// Arranque y navegación por #rutas
import { cargarAjustes, aplicarApariencia, estado, diasHasta, faltan, hoyISO } from './util.js';
import * as hoy from './pantallas/hoy.js';
import * as fisico from './pantallas/fisico.js';
import * as teoria from './pantallas/teoria.js';
import * as calendario from './pantallas/calendario.js';
import * as tests from './pantallas/tests.js';
import * as ajustes from './pantallas/ajustes.js';
import * as entreno from './pantallas/entreno.js';
import * as asistente from './pantallas/asistente.js';
import * as estadisticas from './pantallas/estadisticas.js';
import * as importar from './pantallas/importar.js';
import * as historial from './pantallas/historial.js';
import * as pdf from './pantallas/pdf.js';
import * as simfisico from './pantallas/simfisico.js';
import * as practicos from './pantallas/practicos.js';
import * as salud from './pantallas/salud.js';
import * as convocatorias from './pantallas/convocatorias.js';
import * as noticias from './pantallas/noticias.js';
import * as cambios from './pantallas/cambios.js';
import * as a2 from './pantallas/a2.js';
import * as escuchar from './pantallas/escuchar.js';
import * as portadas from './pantallas/portadas.js';
import { ico } from './iconos.js';
import { arrancarAutomatica } from './sincro.js';
import { cargarPreguntasApp } from './preguntas.js';
import { novedades } from './novedades.js';

// nombre de la ruta: [pantalla, apartado al que pertenece (barra de abajo y enlace «‹ volver»)]
const RUTAS = {
  hoy: [hoy.pantalla, 'hoy'],
  // Estudiar
  estudiar: [portadas.estudiar, 'estudiar'],
  teoria: [teoria.temario, 'estudiar'],
  tema: [teoria.temario, 'estudiar'],
  escuchar: [escuchar.pantalla, 'estudiar'],
  cambios: [cambios.pantalla, 'estudiar'],
  banco: [tests.banco, 'estudiar'],
  test: [tests.preparar, 'estudiar'],
  examen: [tests.examen, 'estudiar'],
  resultado: [tests.resultado, 'estudiar'],
  estadisticas: [estadisticas.pantalla, 'estudiar'],
  supuestos: [practicos.listaSupuestos, 'estudiar'],
  valenciano: [practicos.listaValenciano, 'estudiar'],
  practica: [practicos.hacer, 'estudiar'],
  'practica-ver': [practicos.ver, 'estudiar'],
  a2: [a2.portada, 'estudiar'],
  'a2-tema': [a2.tema, 'estudiar'],
  'a2-pista': [a2.pista, 'estudiar'],
  'a2-test': [a2.test, 'estudiar'],
  'a2-resultado': [a2.resultado, 'estudiar'],
  exportar: [pdf.pantallaExportar, 'estudiar'],
  imprimir: [pdf.pantallaImprimir, 'estudiar'],
  // Físico
  fisico: [portadas.fisico, 'fisico'],
  pruebas: [fisico.pruebas, 'fisico'],
  prueba: [fisico.detalle, 'fisico'],
  plan: [entreno.pantallaPlan, 'fisico'],
  personalizar: [entreno.pantallaPersonalizar, 'fisico'],
  historial: [historial.pantalla, 'fisico'],
  'simulacro-fisico': [simfisico.pantalla, 'fisico'],
  importar: [importar.pantalla, 'fisico'],
  sesion: [entreno.pantallaSesion, 'fisico'],
  ejercicios: [entreno.pantallaEjercicios, 'fisico'],
  guiada: [entreno.pantallaGuiada, 'fisico'],
  // Salud
  salud: [portadas.salud, 'salud'],
  peso: [salud.pantalla, 'salud'],
  dieta: [salud.dieta, 'salud'],
  // Agenda
  agenda: [portadas.agenda, 'agenda'],
  calendario: [calendario.pantalla, 'agenda'],
  asistente: [asistente.pantalla, 'agenda'],
  convocatorias: [convocatorias.pantalla, 'agenda'],
  noticias: [noticias.pantalla, 'agenda'],
  ajustes: [ajustes.pantalla, 'ajustes'],
  bienvenida: [ajustes.bienvenida, ''],
};
const PORTADAS = { estudiar: 'Estudiar', fisico: 'Físico', salud: 'Salud', agenda: 'Agenda' };
const SIN_VOLVER = ['bienvenida', 'examen', 'guiada', 'imprimir', 'hoy', 'ajustes'];
// Color de cada pantalla: el de su apartado, salvo los tests (azul cielo) y las convocatorias (rosa). Inicio lleva el color de acento.
const TONO = { test: 'tests', banco: 'tests', examen: 'tests', resultado: 'tests', estadisticas: 'tests', 'a2-test': 'tests', 'a2-resultado': 'tests', convocatorias: 'conv' };


let main = document.getElementById('contenido');
let rutaAnterior = '';
let pintada = null, completa = false;      // dirección de la pantalla que hay, y si ya ha terminado de cargar
let dia = '';      // día en que se pintó
history.scrollRestoration = 'manual';      // por dónde se abre cada pantalla lo decide navegar(), no el navegador al ir atrás o recargar

async function navegar() {
  const direccion = location.hash, [nombre, ...params] = (direccion.slice(1) || 'hoy').split('/').map(decodeURIComponent);
  if (!estado.ajustes.configurado && nombre !== 'bienvenida') { location.replace('#bienvenida'); return; }
  if (nombre !== 'examen') tests.dejar();      // si hay un test empezado, se queda a medias
  const [fn, seccion] = RUTAS[nombre] || RUTAS.hoy;
  document.querySelectorAll('[data-nav]').forEach(a => {
    const suyo = a.dataset.nav === seccion;
    a.classList.toggle('activo', suyo);
    if (suyo) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  document.querySelector('.nav').classList.toggle('oculto', ['bienvenida', 'examen', 'guiada', 'imprimir'].includes(nombre));
  document.title = 'Oposición PL';
  // Cada pantalla pinta en su propio hueco: si la anterior acaba más tarde, o la repinta un reloj suyo, escribe en el que ya se ha
  // quitado y no pisa la que se ve. Para repintar la misma vale el que hay (así no salta arriba).
  const otra = direccion !== pintada, nueva = otra || !completa;
  if (otra && !(nombre === rutaAnterior && conFoco?.flecha)) conFoco = null;
  if (nueva) { const hueco = main.cloneNode(false); main.replaceWith(hueco); main = hueco; }
  if (otra) {
    document.getElementById('dialogo').close();      // si la anterior dejó un diálogo abierto, tampoco se queda encima
    window.scrollTo(0, 0);      // toda pantalla se abre por arriba. Va antes de pintarla: la que quiera otro sitio se coloca ella después
  }
  pintada = direccion; completa = false; dia = hoyISO();
  const mio = main, tono = TONO[nombre] || seccion, y = window.scrollY;
  const desplegadas = nueva ? [] : [...main.querySelectorAll('details')].map(d => d.open);
  mio.className = tono && tono !== 'hoy' ? 's-' + tono : '';
  try {
    await fn(mio, params, rutaAnterior, nueva);
  } catch (e) {
    console.error(e);
    mio.innerHTML = `<div class="aviso-caja mal">Algo ha fallado al abrir esta pantalla: ${e.message}</div>`;
  }
  if (mio !== main) return;      // mientras cargaba se ha pedido otra
  completa = true;
  // Al repintar la misma pantalla, lo que estaba desplegado sigue así (si no lo ha puesto ya ella)
  const otras = main.querySelectorAll('details');
  if (desplegadas.includes(true) && otras.length === desplegadas.length && ![...otras].some(d => d.open)) {
    otras.forEach((d, i) => { d.open = desplegadas[i]; });
    window.scrollTo(0, y);
  }
  // Dentro de un apartado, un enlace para volver a su portada (si la pantalla no trae ya el suyo o su cabecera con botón de volver)
  if (PORTADAS[seccion] && nombre !== seccion && !SIN_VOLVER.includes(nombre) && !main.querySelector('.volver, .cabecera')) {
    main.insertAdjacentHTML('afterbegin', `<p class="volver"><a href="#${seccion}">‹ ${PORTADAS[seccion]}</a></p>`);
  }
  if (otra && (nombre !== rutaAnterior || !main.contains(document.activeElement))) main.focus({ preventScroll: true });
  rutaAnterior = nombre;
  pieNav();
}

function pieNav() {
  const pie = document.getElementById('nav-pie');
  pie.textContent = faltan(diasHasta(estado.ajustes.fechaExamen));
  if (estado.ajustes.ultimaCopia) pie.innerHTML += `<br>Última copia: ${estado.ajustes.ultimaCopia}`;
}
window.addEventListener('datos-cambiados', pieNav);

// ---- El foco del teclado ----
// Casi todas las pantallas rehacen sus botones al repintarse y quien usa el teclado se quedaría sin sitio: el foco vuelve al mismo control
// (el del mismo id, data-* o enlace). Si ya no está, va a «Deshacer», si se ofrece, o a la pantalla. Con el ratón o el dedo no se toca.
let conFoco = null, conTeclas = false, porSiAcaso;      // conFoco: lo último que lo ha tenido dentro de la pantalla
document.addEventListener('keydown', () => { conTeclas = true; }, true);
document.addEventListener('pointerdown', () => { conTeclas = false; }, true);
document.addEventListener('focusin', ({ target: e }) => {
  if (e === main) conFoco = null;
  if (e === main || !main.contains(e)) return;
  const sel = e.id ? '#' + CSS.escape(e.id) : [...e.attributes].filter(a => /^(data-|href$|name$)/.test(a.name)).map(a => `[${a.name}="${CSS.escape(a.value)}"]`).join('');
  conFoco = { sel, principal: e.matches('.btn.principal'), flecha: !!e.closest('.flechas'), escribe: e.matches('textarea, input:not([type="checkbox"], [type="radio"])') };
});
// Si sigue ahí y lo ha perdido, es que se ha tocado fuera
document.addEventListener('focusout', ({ target: e }) => setTimeout(() => { if (e.isConnected && !e.disabled && document.activeElement === document.body) conFoco = null; }));
function devolverFoco(yaPintada = false) {
  clearTimeout(porSiAcaso);
  if (!conFoco || !conTeclas || document.activeElement !== document.body) return;
  const e = (conFoco.sel && main.querySelector(conFoco.sel)) || (conFoco.principal && main.querySelector('.btn.principal:not(:disabled)'));
  if (e) { if (!conFoco.escribe || !matchMedia('(pointer: coarse)').matches) e.focus({ preventScroll: true }); return; }      // en el móvil saldría el teclado
  if (!yaPintada) { porSiAcaso = setTimeout(devolverFoco, 400, true); return; }      // puede que aún se esté pintando
  conFoco = null;
  (document.querySelector('#aviso.ver button') || main).focus({ preventScroll: true });
}
new MutationObserver(() => devolverFoco()).observe(document.body, { childList: true, subtree: true });
document.getElementById('dialogo').addEventListener('close', () => setTimeout(devolverFoco));

// «Saltar al contenido» (con el teclado) no es una dirección de la app: solo lleva el foco a la pantalla
document.querySelector('.saltar').onclick = e => { e.preventDefault(); main.focus(); };
// Atajo de teclado en el PC para volver a Hoy
document.addEventListener('keydown', e => {
  if (e.altKey && e.key === 'h') location.hash = '#hoy';
});

// Iconos de la barra de apartados
document.querySelectorAll('.nav a[data-ico]').forEach(a => a.insertAdjacentHTML('afterbegin', ico(a.dataset.ico)));

matchMedia('(prefers-color-scheme: dark)').addEventListener('change', aplicarApariencia);
const rutaActual = () => location.hash.slice(1).split('/')[0] || 'hoy';
// Teoría cambia entre lista+detalle (PC) y pantallas separadas (móvil): repintar al cruzar el ancho
matchMedia('(min-width: 1100px)').addEventListener('change', () => { if (['teoria', 'tema'].includes(rutaActual()) && !ocupada()) navegar(); });
window.addEventListener('hashchange', navegar);

// ¿Hay algo a medias que se perdería al repintar? Un ejercicio, un diálogo abierto, el plan que se está eligiendo o algo escrito sin guardar
function ocupada() {
  return ['practica', 'guiada', 'examen', 'simulacro-fisico', 'bienvenida', 'importar', 'asistente'].includes(rutaActual())
    || location.hash === '#plan/elegir' || document.getElementById('dialogo').open
    // Los de buscar y los que se guardan solos (data-solo) solo cuentan mientras se está en ellos
    || [...main.querySelectorAll('input:not([type="checkbox"], [type="radio"], [type="file"]), textarea')].some(e => e.value !== e.defaultValue
      && (e === document.activeElement || !e.matches('[type="search"], [data-solo]')));
}
// Han cambiado los datos por fuera de esta pantalla (al sincronizar, o en otra ventana de la app)
async function datosNuevos() { await cargarAjustes(); if (!ocupada()) navegar(); }
window.addEventListener('datos-de-otra-ventana', datosNuevos);

// Si cambia el día con la app abierta (en el móvil se queda en segundo plano toda la noche), «hoy» ya es otro: se repinta
function mirarDia() { if (!document.hidden && estado.ajustes?.configurado && dia !== hoyISO() && !ocupada()) navegar(); }
setInterval(mirarDia, 60000);
document.addEventListener('visibilitychange', mirarDia);

// Llegan novedades (convocatorias, noticias): se repinta la pantalla que las enseña, salvo que estés leyendo más abajo, con algo
// abierto o escribiendo. En ese caso se verán al volver a entrar.
window.addEventListener('novedades', () => {
  const ocupado = window.scrollY > 200 || document.getElementById('dialogo').open || main.querySelector('details[open]') || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
  if (['hoy', 'agenda', 'noticias', 'convocatorias'].includes(rutaActual()) && !ocupado) navegar();
});
// En el móvil la app se queda abierta en segundo plano: al volver a ella (o al recuperar la conexión) se mira si hay algo nuevo
document.addEventListener('visibilitychange', () => { if (!document.hidden && estado.ajustes?.configurado) novedades(); });
window.addEventListener('online', () => novedades());

(async () => {
  await cargarAjustes();
  aplicarApariencia();
  // Preguntas que trae la app: se añaden al banco (sin bloquear el arranque)
  await cargarPreguntasApp().catch(e => console.warn('Preguntas de la app:', e));
  await navegar();
  // PC con carpeta elegida: sincroniza solo. Si llegan cambios, repinta (salvo que haya algo a medias)
  arrancarAutomatica(r => { if (r.traidos) datosNuevos(); });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('Sin modo sin conexión:', e));
  }
})();
