// Arranque y navegación por #rutas
import { cargarAjustes, aplicarApariencia, estado, diasHasta } from './util.js';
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
history.scrollRestoration = 'manual';      // por dónde se abre cada pantalla lo decide navegar(), no el navegador al ir atrás o recargar

async function navegar() {
  const direccion = location.hash, [nombre, ...params] = (direccion.slice(1) || 'hoy').split('/').map(decodeURIComponent);
  if (!estado.ajustes.configurado && nombre !== 'bienvenida') { location.replace('#bienvenida'); return; }
  if (tests.hayExamenEnCurso() && nombre !== 'examen' && rutaAnterior === 'examen' && !tests.salirPermitido()) {
    history.replaceState(null, '', '#examen');
    return;
  }
  const [fn, seccion] = RUTAS[nombre] || RUTAS.hoy;
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('activo', a.dataset.nav === seccion));
  document.querySelector('.nav').classList.toggle('oculto', ['bienvenida', 'examen', 'guiada', 'imprimir'].includes(nombre));
  document.title = 'Oposición PL';
  // Cada pantalla pinta en su propio hueco: si la anterior acaba más tarde, o la repinta un reloj suyo, escribe en el que ya se ha
  // quitado y no pisa la que se ve. Para repintar la misma vale el que hay (así no salta arriba).
  const otra = direccion !== pintada;
  if (otra || !completa) { const nuevo = main.cloneNode(false); main.replaceWith(nuevo); main = nuevo; }
  if (otra) {
    document.getElementById('dialogo').close();      // si la anterior dejó un diálogo abierto, tampoco se queda encima
    window.scrollTo(0, 0);      // toda pantalla se abre por arriba. Va antes de pintarla: la que quiera otro sitio se coloca ella después
  }
  pintada = direccion; completa = false;
  const mio = main, tono = TONO[nombre] || seccion;
  mio.className = tono && tono !== 'hoy' ? 's-' + tono : '';
  try {
    await fn(mio, params);
  } catch (e) {
    console.error(e);
    mio.innerHTML = `<div class="aviso-caja mal">Algo ha fallado al abrir esta pantalla: ${e.message}</div>`;
  }
  if (mio !== main) return;      // mientras cargaba se ha pedido otra
  completa = true;
  // Dentro de un apartado, un enlace para volver a su portada (si la pantalla no trae ya el suyo o su cabecera con botón de volver)
  const primero = main.firstElementChild;
  const traeVolver = primero && primero.tagName === 'P' && /^‹/.test(primero.textContent.trim());
  if (traeVolver) primero.classList.add('volver');
  else if (PORTADAS[seccion] && nombre !== seccion && !SIN_VOLVER.includes(nombre) && !(primero && primero.classList.contains('cabecera'))) {
    main.insertAdjacentHTML('afterbegin', `<p class="volver"><a href="#${seccion}">‹ ${PORTADAS[seccion]}</a></p>`);
  }
  if (nombre !== rutaAnterior) main.focus({ preventScroll: true });
  rutaAnterior = nombre;
  pieNav();
}

function pieNav() {
  const d = diasHasta(estado.ajustes.fechaExamen);
  const pie = document.getElementById('nav-pie');
  pie.textContent = d == null ? 'Sin fecha de examen' : d >= 0 ? `Faltan ${d} días` : 'Examen pasado';
  if (estado.ajustes.ultimaCopia) pie.innerHTML += `<br>Última copia: ${estado.ajustes.ultimaCopia}`;
}

// Atajo de teclado en el PC para volver a Hoy
document.addEventListener('keydown', e => {
  if (e.altKey && e.key === 'h') location.hash = '#hoy';
});

// Iconos de la barra de apartados
document.querySelectorAll('.nav a[data-ico]').forEach(a => a.insertAdjacentHTML('afterbegin', ico(a.dataset.ico)));

matchMedia('(prefers-color-scheme: dark)').addEventListener('change', aplicarApariencia);
// Teoría cambia entre lista+detalle (PC) y pantallas separadas (móvil): repintar al cruzar el ancho
matchMedia('(min-width: 1100px)').addEventListener('change', () => { if (!tests.hayExamenEnCurso()) navegar(); });
window.addEventListener('hashchange', navegar);

// Llegan novedades (convocatorias, noticias): se repinta la pantalla que las enseña, salvo que estés leyendo más abajo, con algo
// abierto o escribiendo. En ese caso se verán al volver a entrar.
window.addEventListener('novedades', () => {
  const ruta = location.hash.slice(1).split('/')[0] || 'hoy';
  const ocupado = window.scrollY > 200 || document.getElementById('dialogo').open || main.querySelector('details[open]') || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
  if (['hoy', 'agenda', 'noticias', 'convocatorias'].includes(ruta) && !ocupado) navegar();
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
  // PC con carpeta elegida: sincroniza solo. Si llegan cambios, repinta (salvo en pantallas donde se está escribiendo)
  if (estado.ajustes.configurado) arrancarAutomatica(r => {
    const ruta = location.hash.slice(1).split('/')[0];
    if (r.traidos && !['practica', 'guiada', 'examen', 'simulacro-fisico', 'bienvenida'].includes(ruta)) { cargarAjustes().then(navegar); }
  });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('Sin modo sin conexión:', e));
  }
})();
